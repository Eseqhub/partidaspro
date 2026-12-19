'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '@/infra/supabase/client';
import { Player } from '@/core/entities/player';
import { Match, SportType, GameMode, MatchStatus, MatchType } from '@/core/entities/match';
import { PlayerRepository } from '@/infra/repositories/PlayerRepository';
import { MatchRepository } from '@/infra/repositories/MatchRepository';
import { GroupRepository } from '@/infra/repositories/GroupRepository';
import { DraftService, DraftResult } from '@/core/services/DraftService';
import { planRotation, applyIncomingEdit, RotationPlan, RotationRule } from '@/core/services/rotation';
import { TournamentService, BolaoState } from '@/core/services/TournamentService';
import { rotationRuleFor, checkGoalEnd, normalizeMode } from '@/core/services/gameModes';
import { Formation, getFormations, defaultFormation } from '@/presentation/components/dashboard/TacticalBoardV2/formations';
import { AudioService } from '@/infra/services/AudioService';
import { PlayerRole } from '@/presentation/components/dashboard/matches/tabs/TeamAssignmentTab';
import { EventType as CoreEventType } from '@/core/entities/match';
import { enablePush, getPushPermission, sendPush } from '@/infra/services/pushClient';
import { filterProfanity } from '@/core/services/profanityFilter';
import { buildPresenceList, normalizeMemberType, matchStart, priorityDeadline } from '@/core/services/presenceQueue';
import { announceMatch } from '@/infra/actions/presenceActions';

const FIELD_TYPE_PPT: Record<string, number> = {
  'Futsal 5x5': 5, 'Society 6x6': 6, 'Society 7x7': 7, 'Campo 11x11': 11,
};

export type SessionPhase = 'idle' | 'setup' | 'active';

/** Separa a presença salva em times: home, away e fila (queue-1, queue-2...; 'waiting' = fim da fila). */
function splitPresence(presence: any[], resolve: (row: any) => Player | null) {
  const home: Player[] = [];
  const away: Player[] = [];
  const queues = new Map<number, Player[]>();
  for (const row of presence) {
    const player = resolve(row);
    if (!player) continue;
    const team = String(row.team ?? '');
    if (team === 'home') home.push(player);
    else if (team === 'away') away.push(player);
    else {
      const m = /^queue-(\d+)$/.exec(team);
      const idx = m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
      if (!queues.has(idx)) queues.set(idx, []);
      queues.get(idx)!.push(player);
    }
  }
  const queue = [...queues.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => t);
  return { home, away, queue };
}

export function useMatchState(slug: string) {
  const [activeTab, setActiveTab] = useState<'attendance' | 'match' | 'stats' | 'settings' | 'bolao'>('attendance');
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  /** Quando cada presente confirmou (ordem de chegada). */
  const [presenceTimes, setPresenceTimes] = useState<Record<string, string>>({});
  /** Início da partida agendada e prazo (horas antes) da prioridade dos associados. */
  const [schedule, setSchedule] = useState<{ start: string | null; deadlineHours: number }>({ start: null, deadlineHours: 2 });
  const [draftResult, setDraftResult] = useState<DraftResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCreateMatchModalOpen, setIsCreateMatchModalOpen] = useState(false);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [sessionPhase, setSessionPhase] = useState<SessionPhase>('idle');
  const [matchType, setMatchType] = useState<MatchType>('rachao');
  const [score, setScore] = useState({ home: 0, away: 0 });
  const [timer, setTimer] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [accumulatedTime, setAccumulatedTime] = useState(0);
  const [status, setStatus] = useState<MatchStatus>('Pausada');
  const [matchId, setMatchId] = useState<string | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [currentUserName, setCurrentUserName] = useState<string>('Torcedor');
  const [pushStatus, setPushStatus] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  // Notificação popup in-app (toast) para eventos/comentários ao vivo
  const [notification, setNotification] = useState<{
    id: string; kind: 'event' | 'comment'; title: string; subtitle: string; color: string;
  } | null>(null);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [selectedEventType, setSelectedEventType] = useState<CoreEventType>('Gol');
  const [guestPlayers, setGuestPlayers] = useState<string[]>([]);
  const [guestInput, setGuestInput] = useState('');
  const [userRole, setUserRole] = useState<'owner' | 'editor' | 'viewer'>('viewer');
  const [editorInput, setEditorInput] = useState('');
  const [editors, setEditors] = useState<any[]>([]);
  const [teamsQueue, setTeamsQueue] = useState<Player[][]>([]);
  const [consecutiveWins, setConsecutiveWins] = useState(0);
  const [lastWinnerId, setLastWinnerId] = useState<'home' | 'away' | null>(null);
  const [teamAssignments, setTeamAssignments] = useState<Record<string, PlayerRole>>({});
  const [config, setConfig] = useState({
    location: '',
    sessionStartTime: '08:00',
    sessionEndTime: '10:00',
    duration: 10,
    stoppage: 0,
    goalLimit: 0,
    homeColor: 'Branco',
    awayColor: 'Preto',
    playersPerTeam: 7,
    homeTeamName: '',
    awayTeamName: '',
    sport_type: 'Society' as SportType,
    game_mode: 'Rachão' as GameMode,
    tipo_campo: '' as string,
    rotation_rule: 'two_and_out' as 'winner_stays' | 'two_and_out' | 'goal_diff' | 'progressive_goal_diff',
    rotation_goal_diff: 2,
    max_players: 14,
    max_goalkeepers: 2,
    rules_text: '',
    recurrence_day: 'Segunda-feira',
    description: '',
    founded_year: new Date().getFullYear(),
  });
  const [bolaoState, setBolaoState] = useState<BolaoState | null>(null);
  const [nextTeamCtx, setNextTeamCtx] = useState<{
    outgoingName: string;
    incomingTeam: Player[];
    winnerResult: 'home' | 'away' | 'draw';
    goalDiff: number;
    plan: RotationPlan;
  } | null>(null);
  const [mvpPlayerId, setMvpPlayerId] = useState<string | null>(null);
  const [tieBreakOpen, setTieBreakOpen] = useState(false);
  const [homeFormation, setHomeFormation] = useState<Formation>(defaultFormation('Society', 7));
  const [awayFormation, setAwayFormation] = useState<Formation>(defaultFormation('Society', 7));

  const playerRepo    = new PlayerRepository();
  const groupRepo     = new GroupRepository();
  const matchRepo     = new MatchRepository();
  const draftService  = new DraftService();
  const tournamentSvc = new TournamentService();
  const audioService  = new AudioService();

  // Ref para evitar closure stale nos subscriptions de grupo
  const matchIdRef = useRef<string | null>(null);
  useEffect(() => { matchIdRef.current = matchId; }, [matchId]);

  // Offset entre o relógio local e o relógio do servidor (ms).
  // Garante que celular e PC contem o tempo pelo MESMO relógio (o do servidor).
  const clockOffsetRef = useRef<number>(0);
  // "Agora" corrigido para o horário do servidor.
  const serverNow = () => Date.now() + clockOffsetRef.current;

  // Mede o offset do relógio uma vez ao montar (degrada para 0 se a função não existir).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const t0 = Date.now();
        const { data, error } = await supabase.rpc('get_server_time');
        const t1 = Date.now();
        if (error || !data || cancelled) return;
        const serverMs = new Date(data as string).getTime();
        // Compensa metade do round-trip para estimar o "agora" do servidor.
        const localMid = t0 + (t1 - t0) / 2;
        clockOffsetRef.current = serverMs - localMid;
      } catch { /* mantém offset 0 */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const availableFormations = getFormations(config.sport_type, config.playersPerTeam);

  // Dispara um popup in-app que some sozinho após alguns segundos.
  const notifTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushNotification = (n: { kind: 'event' | 'comment'; title: string; subtitle: string; color: string }) => {
    setNotification({ id: `${Date.now()}-${Math.random()}`, ...n });
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    notifTimerRef.current = setTimeout(() => setNotification(null), 5000);
  };
  const dismissNotification = () => {
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    setNotification(null);
  };

  // Estado inicial da permissão de push
  useEffect(() => { setPushStatus(getPushPermission() as any); }, []);

  const handleTestPush = async () => {
    if (!groupId) { alert('Abra uma partida primeiro.'); return; }
    const r: any = await sendPush({
      groupId,
      title: '🔔 Teste de notificação',
      body: 'Se você viu isso, as notificações estão funcionando!',
      url: `/dashboard/${slug}/matches`,
      includeSelf: true,
    });
    if (r?.error) alert('Falha no envio: ' + r.error);
    else if ((r?.total ?? 0) === 0) alert('Nenhum dispositivo inscrito ainda. Clique em "Ativar avisos" primeiro.');
  };

  const handleEnablePush = async () => {
    const res = await enablePush(groupId);
    if (res.ok) { setPushStatus('granted'); return; }
    if (res.reason === 'denied') { setPushStatus('denied'); alert('Permissão de notificação negada. Ative nas configurações do navegador.'); }
    else if (res.reason === 'unsupported') { setPushStatus('unsupported'); alert('Seu navegador não suporta notificações push.'); }
    else if (res.reason === 'vapid-missing') { alert('Notificações ainda não configuradas no servidor.'); }
    else alert('Não foi possível ativar as notificações.');
  };

  const EVENT_NOTIF: Record<string, { title: string; color: string }> = {
    'Gol':             { title: '⚽ GOL!',            color: '#ccff00' },
    'Assistência':     { title: '🎯 Assistência',     color: '#00b4ff' },
    'Cartão Amarelo':  { title: '🟨 Cartão Amarelo',  color: '#EAB308' },
    'Cartão Vermelho': { title: '🟥 Cartão Vermelho', color: '#EF4444' },
    'Craque':          { title: '🏆 Craque da Partida', color: '#FFD700' },
  };

  const fetchPlayers = async (id: string) => {
    try {
      const data = await playerRepo.findAllByGroupId(id);
      setAllPlayers(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveConfig = async () => {
    try {
      setLoading(true);
      if (groupId) {
        await groupRepo.update(groupId, {
          rules_text: config.rules_text || '',
          sport_type_default: config.sport_type,
          recurrence_day: config.recurrence_day,
          description: config.description,
          founded_year: config.founded_year,
        });
        alert('Configurações salvas!');
      }
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar.');
    } finally {
      setLoading(false);
    }
  };

  // ── Init ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    async function init() {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user ?? null;
      const userMeta = user ? (user.user_metadata ?? {}) as any : {};
      if (user) {
        setCurrentUserName(userMeta.name || userMeta.full_name || user.email?.split('@')[0] || 'Torcedor');
      }
      const group = await groupRepo.findBySlug(slug);

      if (group && user) {
        setGroupId(group.id);
        const playersLocal = await playerRepo.findAllByGroupId(group.id).catch(() => [] as Player[]);
        setAllPlayers(playersLocal);
        if (user.email) {
          const matched = playersLocal.find(p => p.email?.toLowerCase() === user.email!.toLowerCase());
          if (matched?.name) setCurrentUserName(matched.name);
        }

        if (group.owner_id === user.id) {
          setUserRole('owner');
          const { data: roles } = await supabase.from('group_roles').select('*').eq('group_id', group.id);
          setEditors(roles || []);
        } else {
          const isEditor = await groupRepo.isEditor(group.id, user.email || '');
          if (isEditor) setUserRole('editor');
        }

        setConfig(prev => ({
          ...prev,
          rules_text: group.rules_text || '',
          sport_type: group.sport_type_default as SportType || 'Society',
          recurrence_day: (group as any).recurrence_day || 'Segunda-feira',
          description: group.description || '',
          founded_year: group.founded_year || new Date().getFullYear(),
        }));

        // A entrada em "Partidas" deve sempre abrir em estado neutro.
        // Não restaurar partidas antigas automaticamente: o organizador deve
        // iniciar uma nova configuração conscientemente. A retomada de sessões
        // anteriores deverá ser oferecida por uma ação explícita na interface.
        const shouldRestorePreviousSession = false;
        const liveMatch = shouldRestorePreviousSession
          ? await matchRepo.findLiveMatch(group.id)
          : null;
        if (liveMatch) {
          setMatchId(liveMatch.id);
          setScore({ home: liveMatch.home_score, away: liveMatch.away_score });
          setAccumulatedTime(liveMatch.timer_seconds);
          setStatus(liveMatch.status);
          if (liveMatch.status === 'Em curso') {
            if (liveMatch.timer_started_at) {
              // Tempo exato: reconstrói a partir do timestamp salvo (relógio do servidor)
              const startedAt = new Date(liveMatch.timer_started_at).getTime();
              const currentTotal = liveMatch.timer_seconds + Math.floor((serverNow() - startedAt) / 1000);
              setTimer(currentTotal);
              setStartTime(startedAt);
            } else {
              // Auto-repair: match rodando sem timer_started_at (deploy antigo)
              // Salva agora para que próximos reloads sejam precisos
              const now = serverNow();
              setTimer(liveMatch.timer_seconds);
              setStartTime(now);
              matchRepo.update(liveMatch.id, {
                timer_started_at: new Date(now).toISOString(),
              }).catch(console.error);
            }
          } else {
            setTimer(liveMatch.timer_seconds);
          }

          const resolvedType: MatchType =
            liveMatch.match_type === 'manual'  ? 'manual'
            : liveMatch.match_type === 'desafio' ? 'desafio'
            : (liveMatch as any).modality === 'Manual'  ? 'manual'
            : (liveMatch as any).modality === 'Bolão'   ? 'rachao'
            : 'rachao';
          setMatchType(resolvedType);
          if ((liveMatch as any).modality === 'Bolão') {
            setConfig(prev => ({ ...prev, game_mode: 'Bolão' }));
          }
          setSessionPhase('active');

          const matchEvents = await matchRepo.getEvents(liveMatch.id);
          setEvents(matchEvents);

          const matchComments = await matchRepo.getComments(liveMatch.id).catch(() => []);
          setComments(matchComments);

          setConfig(prev => ({
            ...prev,
            homeTeamName:    liveMatch.home_team_name   || prev.homeTeamName,
            awayTeamName:    liveMatch.away_team_name   || prev.awayTeamName,
            homeColor:       liveMatch.home_color       || prev.homeColor,
            awayColor:       liveMatch.away_color       || prev.awayColor,
            duration:        liveMatch.duration_minutes || prev.duration,
            stoppage:        liveMatch.stoppage_minutes ?? prev.stoppage,
            goalLimit:       liveMatch.goal_limit       ?? prev.goalLimit,
            sport_type:     (liveMatch.sport_type as any) || prev.sport_type,
            playersPerTeam:  FIELD_TYPE_PPT[liveMatch.field_type || ''] ?? prev.playersPerTeam,
            tipo_campo:      liveMatch.field_type || prev.tipo_campo,
          }));

          const presence = await matchRepo.getPresence(liveMatch.id);
          if (presence.length > 0) {
            const resolvePlayer = (p: any): Player | null =>
              p.player ?? playersLocal.find((pl: Player) => pl.id === p.player_id) ?? null;
            const { home: homePlayers, away: awayPlayers, queue } = splitPresence(presence, resolvePlayer);
            const allPresenceIds = presence.map((p: any) => p.player_id).filter(Boolean);
            setSelectedPlayerIds(allPresenceIds);

            if (homePlayers.length > 0 || awayPlayers.length > 0) {
              setDraftResult({
                homeTeam: homePlayers,
                awayTeam: awayPlayers,
                queue,
                waitingList: queue.flat(),
                homeRating: draftService.teamRating(homePlayers),
                awayRating: draftService.teamRating(awayPlayers),
              });
              setTeamsQueue(queue);
              setActiveTab('match');
            } else {
              setActiveTab('attendance');
            }
          } else {
            setActiveTab('attendance');
          }
        }

        // Partida agendada pelo assistente do clube (?match=<id>): abre a chamada dela,
        // com o modo e as configurações escolhidas lá.
        const scheduledId = new URLSearchParams(window.location.search).get('match');
        if (!liveMatch && scheduledId) {
          const { data: sm } = await supabase
            .from('matches').select('*').eq('id', scheduledId).eq('group_id', group.id).maybeSingle();
          if (sm && sm.status === 'Agendada') {
            const mode = normalizeMode(sm.modality === 'Bolão' ? 'Bolão' : (sm.game_mode || sm.modality));
            const type: MatchType = sm.match_type === 'manual' || sm.modality === 'Manual' ? 'manual'
              : sm.match_type === 'desafio' ? 'desafio' : 'rachao';
            setMatchType(type);
            setMatchId(sm.id);
            setScore({ home: 0, away: 0 });
            setStatus('Agendada');
            setConfig(prev => ({
              ...prev,
              game_mode:      mode as GameMode,
              homeTeamName:   sm.home_team_name || prev.homeTeamName,
              awayTeamName:   sm.away_team_name || prev.awayTeamName,
              homeColor:      sm.home_color || prev.homeColor,
              awayColor:      sm.away_color || prev.awayColor,
              duration:       sm.duration_minutes || prev.duration,
              goalLimit:      sm.goal_limit ?? prev.goalLimit,
              sport_type:     (sm.sport_type as SportType) || prev.sport_type,
              playersPerTeam: sm.max_players > 1 ? Math.round(sm.max_players / 2) : (FIELD_TYPE_PPT[sm.field_type || ''] ?? prev.playersPerTeam),
              tipo_campo:     sm.field_type || prev.tipo_campo,
              location:       sm.location || prev.location,
            }));
            setSchedule({ start: matchStart(sm.date, sm.start_time)?.toISOString() ?? null, deadlineHours: sm.priority_deadline_hours ?? 2 });
            // Quem já confirmou presença pelo link entra marcado.
            await syncPresenceFromDb(sm.id);
            setSessionPhase('setup');
            setActiveTab('attendance');
          }
        }
      }
      setLoading(false);
    }
    init();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // Atualiza formações quando sport/playersPerTeam muda
  useEffect(() => {
    const def = defaultFormation(config.sport_type, config.playersPerTeam);
    setHomeFormation(def);
    setAwayFormation(def);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.sport_type, config.playersPerTeam]);

  // Realtime: match
  useEffect(() => {
    if (!matchId) return;
    const sub = matchRepo.subscribeToMatch(matchId, updated => {
      // Ignora eventos atrasados de um jogo que já não é o atual
      if (!updated?.id || updated.id !== matchIdRef.current) return;
      setScore({ home: updated.home_score, away: updated.away_score });
      setStatus(updated.status);
      if (updated.status === 'Em curso' && updated.timer_started_at) {
        const startedAt = new Date(updated.timer_started_at).getTime();
        setAccumulatedTime(updated.timer_seconds);
        setStartTime(startedAt);
      } else {
        setAccumulatedTime(updated.timer_seconds);
        setTimer(updated.timer_seconds);
        setStartTime(null);
      }
    });
    return () => { supabase.removeChannel(sub); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  // Realtime: eventos
  useEffect(() => {
    if (!matchId) return;
    const sub = matchRepo.subscribeToEvents(matchId, (raw) => {
      const player = allPlayers.find(p => p.id === raw.player_id);
      const playerName = player?.name ?? 'Jogador';
      setEvents(prev => {
        if (prev.some(e => e.id === raw.id)) return prev; // já adicionado localmente
        const enriched = { ...raw, player: player ? { name: player.name } : undefined };
        // Popup só para eventos vindos de OUTRO dispositivo (novos aqui)
        const meta = EVENT_NOTIF[raw.type];
        if (meta) pushNotification({ kind: 'event', title: meta.title, subtitle: playerName, color: meta.color });
        return [enriched, ...prev];
      });
    });
    return () => { supabase.removeChannel(sub); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, allPlayers]);

  // Realtime: comentários
  useEffect(() => {
    if (!matchId) return;
    const sub = matchRepo.subscribeToComments(matchId, (raw) => {
      setComments(prev => {
        if (prev.some(c => c.id === raw.id)) return prev; // já adicionado localmente
        pushNotification({ kind: 'comment', title: `💬 ${raw.author_name}`, subtitle: raw.message, color: '#a78bfa' });
        return [raw, ...prev];
      });
    });
    return () => { supabase.removeChannel(sub); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  // Não assumir partidas criadas em outro dispositivo automaticamente.
  // A tela só muda de idle para setup quando o próprio organizador escolhe
  // "Criar partida" e conclui a configuração. Isso evita que eventos realtime
  // de partidas antigas/teste abram e finalizem uma partida sem consentimento.


  // Realtime: presença alterada (garante que outros dispositivos vejam os times mesmo em rede lenta)
  useEffect(() => {
    if (!matchId) return;
    let debounce: ReturnType<typeof setTimeout>;
    const sub = matchRepo.subscribeToPresence(matchId, async () => {
      clearTimeout(debounce);
      debounce = setTimeout(async () => {
        const presence = await matchRepo.getPresence(matchId);
        if (!presence.length) return;
        const { home: homePlayers, away: awayPlayers, queue } = splitPresence(presence, (row: any) => row.player ?? null);
        if (homePlayers.length > 0 || awayPlayers.length > 0) {
          // Só atualiza se o dispositivo atual ainda não tem times definidos
          setDraftResult(prev => {
            if (prev && prev.homeTeam.length > 0) return prev;
            return {
              homeTeam: homePlayers,
              awayTeam: awayPlayers,
              queue,
              waitingList: queue.flat(),
              homeRating: draftService.teamRating(homePlayers),
              awayRating: draftService.teamRating(awayPlayers),
            };
          });
          setTeamsQueue(prev => (prev.length > 0 ? prev : queue));
          setActiveTab(prev => (prev === 'attendance' ? 'match' : prev));
        }
      }, 800);
    });
    return () => {
      clearTimeout(debounce);
      supabase.removeChannel(sub);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  // Timer local
  useEffect(() => {
    let interval: any;
    if (status === 'Em curso' && startTime) {
      interval = setInterval(() => {
        const now = serverNow();
        const elapsed = Math.floor((now - startTime) / 1000);
        const currentTotal = accumulatedTime + elapsed;
        const limitSeconds = (Number(config.duration || 0) + Number(config.stoppage || 0)) * 60;
        setTimer(currentTotal);
        // Sem duração válida, nunca encerrar automaticamente.
        // A partida só pode acabar pelo relógio depois de iniciada pelo usuário.
        if (limitSeconds > 0 && currentTotal >= limitSeconds) {
          audioService.playEndAlarm();
          setStatus('Finalizada');
          setAccumulatedTime(limitSeconds);
          setStartTime(null);
          if (matchId) {
            matchRepo.update(matchId, {
              status: 'Finalizada',
              timer_seconds: limitSeconds,
              timer_started_at: null,
            }).catch(console.error);
          }
        }
      }, 500);
    }
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, startTime, accumulatedTime, config.duration]);

  // ── Actions ───────────────────────────────────────────────────────────────

  const toggleTimer = async () => {
    const now = serverNow();
    const newStatus: MatchStatus = status === 'Em curso' ? 'Pausada' : 'Em curso';
    let newAccumulated = accumulatedTime;
    if (status === 'Em curso') {
      const elapsed = Math.floor((now - (startTime || now)) / 1000);
      newAccumulated = accumulatedTime + elapsed;
      setAccumulatedTime(newAccumulated);
      setStartTime(null);
      setStatus(newStatus);
      if (matchId) {
        await matchRepo.update(matchId, {
          status: newStatus,
          timer_seconds: newAccumulated,
          timer_started_at: null,
        }).catch(console.error);
      }
    } else {
      setStartTime(now);
      setStatus(newStatus);
      if (matchId) {
        await matchRepo.update(matchId, {
          status: newStatus,
          timer_seconds: newAccumulated,
          timer_started_at: new Date(now).toISOString(),
        }).catch(console.error);
      }
    }
  };

  /** Encerra o jogo atual agora (fim pelo placar). */
  const endMatchNow = async () => {
    const now = serverNow();
    const total = status === 'Em curso' && startTime
      ? accumulatedTime + Math.floor((now - startTime) / 1000)
      : accumulatedTime;
    audioService.playEndAlarm();
    setStatus('Finalizada');
    setAccumulatedTime(total);
    setTimer(total);
    setStartTime(null);
    if (matchId) {
      await matchRepo.update(matchId, { status: 'Finalizada', timer_seconds: total, timer_started_at: null })
        .catch(console.error);
    }
  };

  /** Placar mudado direto no "+/−" do placar: aplica também o fim pelo placar. */
  const applyScoreChange = async (ns: { home: number; away: number }) => {
    const before = score;
    setScore(ns);
    if (matchId) await matchRepo.update(matchId, { home_score: ns.home, away_score: ns.away }).catch(console.error);
    if (ns.home + ns.away <= before.home + before.away) return; // só confere quando sai gol
    const chk = checkGoalEnd(config.game_mode, config.goalLimit, before, ns);
    if (chk.vira) {
      pushNotification({ kind: 'event', title: 'VIRA!', subtitle: 'Troquem de lado', color: '#ccff00' });
      audioService.playBip(660, 0.25);
    }
    if (chk.ended && status !== 'Finalizada') await endMatchNow();
  };

  const handleAddEvent = async (playerId: string, team: 'home' | 'away', type: CoreEventType) => {
    if (!matchId) {
      alert('Nenhuma partida ativa. Recarregue a página.');
      return;
    }
    // Anti-duplicado: mesmo jogador + mesmo tipo dentro de 10s é ignorado (toque duplo / 2 dispositivos)
    const isDup = events.some(e =>
      e.type === type && e.player_id === playerId && e.team === team &&
      Math.abs((e.minute ?? 0) - timer) <= 10,
    );
    if (isDup) { setIsEventModalOpen(false); return; }
    try {
      // minute guarda o tempo EXATO do evento em segundos (formatado mm:ss na exibição)
      const newEvent = await matchRepo.addEvent({ match_id: matchId, player_id: playerId, type, team, minute: timer });
      setEvents(prev => [newEvent, ...prev]);
      if (type === 'Gol') {
        const ns = { home: team === 'home' ? score.home + 1 : score.home, away: team === 'away' ? score.away + 1 : score.away };
        setScore(ns);
        await matchRepo.update(matchId, { home_score: ns.home, away_score: ns.away });
        // Modos com fim pelo placar (Dois ou Dez, Vira-Acaba, limite de gols)
        const chk = checkGoalEnd(config.game_mode, config.goalLimit, score, ns);
        if (chk.vira) {
          pushNotification({ kind: 'event', title: 'VIRA!', subtitle: 'Troquem de lado', color: '#ccff00' });
          audioService.playBip(660, 0.25);
        }
        if (chk.ended && status !== 'Finalizada') await endMatchNow();
      }
      setIsEventModalOpen(false);

      // Push para dispositivos com o app fechado (best-effort)
      if (groupId) {
        const playerName = allPlayers.find(p => p.id === playerId)?.name ?? 'Jogador';
        const meta = EVENT_NOTIF[type];
        if (meta) sendPush({
          groupId,
          title: meta.title,
          body: `${playerName} · ${config.homeTeamName || 'Time A'} ${score.home + (type === 'Gol' && team === 'home' ? 1 : 0)} x ${score.away + (type === 'Gol' && team === 'away' ? 1 : 0)} ${config.awayTeamName || 'Time B'}`,
          url: matchId ? `/${slug}/ao-vivo/${matchId}` : `/dashboard/${slug}/matches`,
        });
      }
    } catch (error: any) {
      console.error('[handleAddEvent]', error);
      alert(`Erro ao registrar ${type}: ${error?.message ?? 'verifique o console'}`);
    }
  };

  const handleElectMVP = async (playerId: string, team: 'home' | 'away') => {
    if (!matchId) return;
    try {
      const newEvent = await matchRepo.addEvent({
        match_id: matchId, player_id: playerId, type: 'Craque', team, minute: timer,
      });
      setEvents(prev => [newEvent, ...prev.filter(e => e.type !== 'Craque')]);
      setMvpPlayerId(playerId);
    } catch (error) { console.error(error); }
  };

  const handleAddComment = async (message: string, authorName?: string) => {
    const text = filterProfanity(message.trim());
    if (!text || !matchId) return;
    const author = authorName?.trim() || currentUserName;
    try {
      const newComment = await matchRepo.addComment({
        match_id: matchId, author_name: author, message: text,
      });
      setComments(prev => [newComment, ...prev]);

      if (groupId) sendPush({
        groupId,
        title: `💬 ${author}`,
        body: text,
        url: matchId ? `/${slug}/ao-vivo/${matchId}` : `/dashboard/${slug}/matches`,
      });
    } catch (error: any) {
      console.error('[handleAddComment]', error);
      alert(`Erro ao comentar: ${error?.message ?? 'verifique o console'}`);
    }
  };

  const computeScorers = (): { name: string; team: 'home' | 'away'; goals: number }[] => {
    const map = new Map<string, { name: string; team: 'home' | 'away'; goals: number }>();
    events.filter(e => e.type === 'Gol').forEach((e: any) => {
      const key = e.player_id;
      if (!map.has(key)) map.set(key, { name: e.player?.name ?? '?', team: e.team, goals: 0 });
      map.get(key)!.goals++;
    });
    return Array.from(map.values()).sort((a, b) => b.goals - a.goals);
  };

  /** Lê do banco quem confirmou presença (pelo link/app ou marcado aqui) e atualiza a chamada. */
  async function syncPresenceFromDb(id: string, announce = false) {
    const presence = await matchRepo.getPresence(id).catch(() => [] as any[]);
    const confirmed = presence.filter((p: any) => (!p.status || p.status === 'Confirmado') && p.player_id);
    const ids = confirmed.map((p: any) => p.player_id as string);
    // jogador novo (cadastrou-se pelo link) ainda não está na lista do clube
    const fresh = confirmed.map((p: any) => p.player).filter(Boolean) as Player[];
    setAllPlayers(prev => {
      const have = new Set(prev.map(p => p.id));
      const add = fresh.filter(p => !have.has(p.id));
      return add.length ? [...prev, ...add] : prev;
    });
    setPresenceTimes(prev => {
      const next = { ...prev };
      for (const p of confirmed) next[p.player_id] = p.confirmed_at ?? p.created_at ?? next[p.player_id] ?? new Date().toISOString();
      return next;
    });
    setSelectedPlayerIds(prev => {
      if (announce) {
        const added = ids.filter(x => !prev.includes(x));
        for (const pid of added) {
          const name = confirmed.find((p: any) => p.player_id === pid)?.player?.name ?? 'Jogador';
          pushNotification({ kind: 'event', title: `${name} confirmou`, subtitle: 'Presença confirmada pelo app', color: '#ccff00' });
        }
      }
      return ids;
    });
  }

  const togglePlayerAttendance = async (id: string) => {
    const isPresent = selectedPlayerIds.includes(id);
    setSelectedPlayerIds(prev => isPresent ? prev.filter(pId => pId !== id) : [...prev, id]);
    if (!isPresent) setPresenceTimes(prev => ({ ...prev, [id]: prev[id] ?? new Date().toISOString() }));
    if (matchId) {
      await matchRepo.setPlayerPresence(matchId, id, !isPresent).catch(console.error);
    }
  };

  // Chamada ao vivo: quem confirma pelo app/link aparece sozinho na lista.
  useEffect(() => {
    if (!matchId || sessionPhase !== 'setup' || status !== 'Agendada') return;
    const ch = supabase
      .channel(`chamada-${matchId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_presence', filter: `match_id=eq.${matchId}` },
        () => { syncPresenceFromDb(matchId, true); })
      // desconfirmação não chega como evento da presença (exclusão): cada mudança feita pelo
      // jogador grava um aviso da partida, que serve de gatilho para reler a lista
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `match_id=eq.${matchId}` },
        () => { syncPresenceFromDb(matchId, false); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, sessionPhase, status]);

  /** Presentes na ordem de prioridade (associados → pagantes → convidados; depois do prazo, por chegada). */
  const presenceOrder = useMemo(() => {
    const byId = new Map(allPlayers.map(p => [p.id, p]));
    const start = schedule.start ? new Date(schedule.start) : null;
    const deadline = priorityDeadline(start, schedule.deadlineHours);
    const base = Date.now();
    return buildPresenceList(
      selectedPlayerIds.map((id, i) => {
        const p = byId.get(id) as any;
        return {
          playerId: id,
          type: normalizeMemberType(p?.member_type, p?.is_mensalista),
          // sem horário salvo: mantém a ordem em que foi marcado
          confirmedAt: presenceTimes[id] ?? new Date(base + i).toISOString(),
        };
      }),
      Math.max(2, config.playersPerTeam * 2),
      deadline,
    );
  }, [allPlayers, selectedPlayerIds, presenceTimes, schedule, config.playersPerTeam]);
  const orderedSelectedIds = presenceOrder.items.map(i => i.playerId);

  /**
   * Criar partida: já grava o registro (data/hora) para os jogadores confirmarem pelo app
   * e avisa todo o clube.
   */
  const openScheduledMatch = async (cfg: {
    date: string; sessionStartTime: string; sessionEndTime?: string; playersPerTeam: number; location?: string;
    game_mode?: string; sport_type?: string; deadlineHours?: number; duration?: number; goalLimit?: number;
    homeTeamName?: string; awayTeamName?: string; homeColor?: string; awayColor?: string;
  }) => {
    if (!groupId) return null;
    const start = matchStart(cfg.date, cfg.sessionStartTime);
    const rec = await createMatchRecord({
      date: (start ?? new Date()).toISOString(),
      start_time: cfg.sessionStartTime || null, // hora local do clube (ver APP_TIMEZONE)
      end_time: cfg.sessionEndTime || null,
      max_players: cfg.playersPerTeam * 2,
      location: cfg.location || null,
      priority_deadline_hours: cfg.deadlineHours ?? 2,
      // o config do estado ainda não foi atualizado neste clique: grava o que veio do formulário
      ...(cfg.game_mode ? { game_mode: cfg.game_mode } : {}),
      ...(cfg.sport_type ? { sport_type: cfg.sport_type } : {}),
      ...(cfg.duration ? { duration_minutes: cfg.duration } : {}),
      ...(cfg.goalLimit != null ? { goal_limit: cfg.goalLimit } : {}),
      ...(cfg.homeTeamName ? { home_team_name: cfg.homeTeamName } : {}),
      ...(cfg.awayTeamName ? { away_team_name: cfg.awayTeamName } : {}),
      ...(cfg.homeColor ? { home_color: cfg.homeColor } : {}),
      ...(cfg.awayColor ? { away_color: cfg.awayColor } : {}),
      field_type: cfg.sport_type === 'Futsal' ? 'Futsal 5x5' : cfg.sport_type === 'Campo' ? 'Campo 11x11' : cfg.playersPerTeam <= 6 ? 'Society 6x6' : 'Society 7x7',
    });
    if (!rec) return null;
    setMatchId(rec.id);
    setStatus('Agendada');
    setPresenceTimes({});
    setSchedule({ start: start?.toISOString() ?? null, deadlineHours: cfg.deadlineHours ?? 2 });
    announceMatch(rec.id).catch(() => {});
    return rec;
  };

  const createMatchRecord = async (extraFields: Record<string, any> = {}) => {
    if (!groupId) return null;
    try {
      return await matchRepo.create({
        group_id: groupId,
        date: new Date().toISOString(),
        status: 'Agendada',
        home_score: 0,
        away_score: 0,
        home_team_name: config.homeTeamName || 'Time A',
        away_team_name: config.awayTeamName || 'Time B',
        timer_seconds: 0,
        duration_minutes: config.duration,
        stoppage_minutes: config.stoppage,
        goal_limit: config.goalLimit,
        home_color: config.homeColor,
        away_color: config.awayColor,
        sport_type: config.sport_type,
        game_mode: config.game_mode,
        field_type: (
          config.sport_type === 'Futsal' ? 'Futsal 5x5' :
          config.sport_type === 'Campo'  ? 'Campo 11x11' :
          config.playersPerTeam <= 6     ? 'Society 6x6' : 'Society 7x7'
        ) as Match['field_type'],
        max_players: config.max_players,
        max_goalkeepers: config.max_goalkeepers,
        match_fee: 0,
        ...extraFields,
      });
    } catch {
      try {
        return await matchRepo.create({
          group_id: groupId,
          date: new Date().toISOString(),
          status: 'Agendada',
          home_score: 0,
          away_score: 0,
          timer_seconds: 0,
          duration_minutes: config.duration,
          stoppage_minutes: config.stoppage,
          goal_limit: config.goalLimit,
        } as any);
      } catch (fbErr) {
        console.error('Fallback de criação falhou:', fbErr);
        return null;
      }
    }
  };

  /**
   * 1º jogo da sessão: se a sessão veio de uma partida agendada (ainda sem times),
   * usa esse registro em vez de criar outro.
   */
  const reuseScheduledOrCreate = async (extraFields: Record<string, any> = {}) => {
    if (matchId && !draftResult && status === 'Agendada') {
      try {
        return await matchRepo.update(matchId, {
          home_team_name: config.homeTeamName || 'Time A',
          away_team_name: config.awayTeamName || 'Time B',
          game_mode: config.game_mode,
          goal_limit: config.goalLimit,
          duration_minutes: config.duration,
          ...extraFields,
        } as any);
      } catch (err) {
        console.error('[reuseScheduledOrCreate]', err);
      }
    }
    return createMatchRecord(extraFields);
  };

    /** Monta o payload de presença: home/away/queue-N (fila preserva a ordem dos times). */
  const buildPresencePayload = (home: Player[], away: Player[], queue: Player[][]) => {
    const isReal = (p: Player) => !p.id.startsWith('guest-');
    return [
      ...home.filter(isReal).map(p => ({ player_id: p.id, team: 'home' })),
      ...away.filter(isReal).map(p => ({ player_id: p.id, team: 'away' })),
      ...queue.flatMap((t, i) => t.filter(isReal).map(p => ({ player_id: p.id, team: `queue-${i + 1}` }))),
    ];
  };

  /**
   * Ajuste manual do sorteio pelo organizador. `teams` = [Time A, Time B, fila 1, fila 2...].
   * Atualiza a tela e grava a escalação.
   */
  const applyAdjustedTeams = async (teams: Player[][]) => {
    if (!draftResult) return;
    const [homeTeam = [], awayTeam = [], ...rest] = teams;
    const queue = rest.filter(t => t.length > 0);
    setDraftResult(prev => prev ? {
      ...prev, homeTeam, awayTeam, queue, allTeams: [homeTeam, awayTeam, ...queue], waitingList: queue.flat(),
      homeRating: draftService.teamRating(homeTeam), awayRating: draftService.teamRating(awayTeam),
    } : prev);
    setTeamsQueue(queue);
    if (matchId) await matchRepo.savePresenceBatch(matchId, buildPresencePayload(homeTeam, awayTeam, queue)).catch(console.error);
  };

  const handleDraft = async () => {
    try {
      // Técnicos puros não entram no sorteio (técnico-jogador entra normal).
      // Ordem = ordem de chegada (ordem em que a presença foi marcada).
      const byId = new Map(allPlayers.map(p => [p.id, p]));
      const realPlayers = orderedSelectedIds
        .map(id => byId.get(id))
        .filter((p): p is Player => !!p && p.role !== 'tecnico');
      const stamp = Date.now();
      const guests: Player[] = guestPlayers.map((name, i) => ({
        id: `guest-${i}-${stamp}`,
        name: `${name} (Avulso)`,
        group_id: groupId || '',
        rating: 3,
        skill_level: 5,
        positions: ['SA'] as any,
        status: 'Ativo',
        is_mensalista: false,
      } as Player));

      const totalAvailable = [...realPlayers, ...guests];
      if (totalAvailable.length < 2) return alert('Mínimo de 2 jogadores!');

      const playersPerTeam = config.playersPerTeam;

      if (config.game_mode === 'Bolão') {
        const result = draftService.generateBolao(totalAvailable, playersPerTeam);
        const allTeams = result.allTeams ?? [result.homeTeam, result.awayTeam];
        const newBolao = tournamentSvc.initBolao(allTeams);
        setBolaoState(newBolao);

        const teamById = (id: string) => newBolao.teams.find(t => t.id === id)?.players ?? [];
        const homeTeam = teamById(newBolao.currentHomeId);
        const awayTeam = teamById(newBolao.currentAwayId);
        const queue = newBolao.queue.map(teamById);

        setDraftResult({
          homeTeam,
          awayTeam,
          queue,
          allTeams,
          waitingList: queue.flat(),
          homeRating: draftService.teamRating(homeTeam),
          awayRating: draftService.teamRating(awayTeam),
        });
        setConfig(prev => ({
          ...prev,
          homeTeamName: newBolao.teams.find(t => t.id === newBolao.currentHomeId)?.name ?? prev.homeTeamName,
          awayTeamName: newBolao.teams.find(t => t.id === newBolao.currentAwayId)?.name ?? prev.awayTeamName,
        }));

        const newMatch = await reuseScheduledOrCreate({
          match_type: 'rachao', game_mode: 'Bolão',
          home_team_name: newBolao.teams.find(t => t.id === newBolao.currentHomeId)?.name ?? 'Time A',
          away_team_name: newBolao.teams.find(t => t.id === newBolao.currentAwayId)?.name ?? 'Time B',
        });
        if (newMatch) {
          setMatchId(newMatch.id);
          await matchRepo.savePresenceBatch(newMatch.id, buildPresencePayload(homeTeam, awayTeam, queue));
        }

        setSessionPhase('active');
        setActiveTab('bolao' as any);
        return;
      }

      const result = draftService.balanceTeams(totalAvailable, playersPerTeam);
      const queue = result.queue ?? [];
      setDraftResult(result);
      setTeamsQueue(queue);
      setConsecutiveWins(0);
      setLastWinnerId(null);

      const newMatch = await reuseScheduledOrCreate({ match_type: 'rachao' });
      if (newMatch) {
        setMatchId(newMatch.id);
        await matchRepo.savePresenceBatch(newMatch.id, buildPresencePayload(result.homeTeam, result.awayTeam, queue));
      }

      setSessionPhase('active');
      setActiveTab('match');
    } catch (err: any) {
      console.error('[handleDraft] erro:', err);
      alert('Erro ao sortear: ' + (err?.message ?? 'tente novamente'));
    }
  };

  const handleConfirmTeams = async () => {
    const homeStarters = allPlayers.filter(p => teamAssignments[p.id] === 'home-starter');
    const homeReserves = allPlayers.filter(p => teamAssignments[p.id] === 'home-reserve');
    const awayStarters = allPlayers.filter(p => teamAssignments[p.id] === 'away-starter');
    const awayReserves = allPlayers.filter(p => teamAssignments[p.id] === 'away-reserve');

    const homeTeam    = [...homeStarters, ...homeReserves];
    const awayTeam    = [...awayStarters, ...awayReserves];
    // Só quem está presente e não foi escalado fica na espera
    const waitingList = allPlayers.filter(p => selectedPlayerIds.includes(p.id) && !teamAssignments[p.id]);

    setDraftResult({
      homeTeam,
      awayTeam,
      waitingList,
      queue: waitingList.length ? [waitingList] : [],
      allTeams: [homeTeam, awayTeam],
      homeRating: draftService.teamRating(homeTeam),
      awayRating: draftService.teamRating(awayTeam),
    });
    setTeamsQueue(waitingList.length ? [waitingList] : []);

    const newMatch = await reuseScheduledOrCreate({ match_type: 'manual' });
    if (newMatch) {
      setMatchId(newMatch.id);
      const presencePayload = [
        ...homeTeam.map(p => ({ player_id: p.id, team: 'home' })),
        ...awayTeam.map(p => ({ player_id: p.id, team: 'away' })),
        ...waitingList.map(p => ({ player_id: p.id, team: 'waiting' })),
      ];
      await matchRepo.savePresenceBatch(newMatch.id, presencePayload);
    }

    setSessionPhase('active');
    setActiveTab('match');
  };

  const handleBolaoNext = async () => {
    if (!bolaoState) return;
    const newBolao = tournamentSvc.processResult(bolaoState, score.home, score.away);
    setBolaoState(newBolao);

    if (newBolao.phase === 'done') {
      setStatus('Finalizada');
      return;
    }

    const allTeams = newBolao.teams;
    const homeTeam = allTeams.find(t => t.id === newBolao.currentHomeId)?.players ?? [];
    const awayTeam = allTeams.find(t => t.id === newBolao.currentAwayId)?.players ?? [];
    const queue = newBolao.queue.map(id => allTeams.find(t => t.id === id)?.players ?? []);

    setDraftResult({
      homeTeam, awayTeam,
      queue,
      waitingList: queue.flat(),
      homeRating: draftService.teamRating(homeTeam),
      awayRating: draftService.teamRating(awayTeam),
    });

    const homeTeamRec = newBolao.teams.find(t => t.id === newBolao.currentHomeId);
    const awayTeamRec = newBolao.teams.find(t => t.id === newBolao.currentAwayId);
    setConfig(prev => ({
      ...prev,
      homeTeamName: homeTeamRec?.name ?? prev.homeTeamName,
      awayTeamName: awayTeamRec?.name ?? prev.awayTeamName,
    }));

    setScore({ home: 0, away: 0 });
    setTimer(0); setAccumulatedTime(0); setStartTime(null); setStatus('Agendada');
    setMvpPlayerId(null);

    // Próximo jogo do torneio = registro novo (o anterior já está finalizado).
    const previousMatchId = matchId;
    matchIdRef.current = null;
    const nextMatch = await createMatchRecord({
      match_type: 'rachao', game_mode: 'Bolão',
      home_team_name: homeTeamRec?.name ?? 'Time A',
      away_team_name: awayTeamRec?.name ?? 'Time B',
    });
    if (nextMatch) {
      matchIdRef.current = nextMatch.id;
      setMatchId(nextMatch.id);
      await matchRepo.savePresenceBatch(nextMatch.id, buildPresencePayload(homeTeam, awayTeam, queue));
    } else {
      matchIdRef.current = previousMatchId;
      alert('Não foi possível criar o próximo jogo no servidor. Verifique a conexão.');
    }
  };

  const handleNextMatch = async (winner: 'home' | 'away' | 'draw', opts: { tieBreak?: boolean } = {}) => {
    if (bolaoState) { await handleBolaoNext(); return; }
    if (!draftResult) return;

    const plan = planRotation({
      home: draftResult.homeTeam,
      away: draftResult.awayTeam,
      queue: teamsQueue,
      winner,
      goalDiff: Math.abs(score.home - score.away),
      consecutiveWins,
      lastWinner: lastWinnerId,
      rule: rotationRuleFor(config.game_mode, config.rotation_rule) as RotationRule,
      requiredGoalDiff: config.rotation_goal_diff ?? 2,
      tieBreak: !!opts.tieBreak,
      playersPerTeam: config.playersPerTeam,
    });

    const name = (side: 'home' | 'away') =>
      side === 'home' ? (config.homeTeamName || 'Time A') : (config.awayTeamName || 'Time B');
    const loserName = winner === 'draw'
      ? `${name('home')} e ${name('away')}`
      : name(winner === 'home' ? 'away' : 'home');
    const outgoingName = plan.winnerLeft ? `${name('home')} e ${name('away')}` : loserName;

    setNextTeamCtx({
      outgoingName,
      incomingTeam: plan.incomingSide === 'home' ? plan.home : plan.away,
      winnerResult: winner,
      goalDiff: Math.abs(score.home - score.away),
      plan,
    });
  };

  const confirmNextTeam = async (incomingTeam: Player[]) => {
    if (!draftResult || !nextTeamCtx) return;
    const { plan } = nextTeamCtx;
    setNextTeamCtx(null);
    // A partir daqui o jogo anterior acabou: avisos realtime atrasados dele
    // (placar, "Finalizada") não podem mais mexer na tela do próximo jogo.
    const previousMatchId = matchId;
    matchIdRef.current = null;

    const plannedIncoming = plan.incomingSide === 'home' ? plan.home : plan.away;
    const newQueue = applyIncomingEdit(plannedIncoming, incomingTeam, plan.queue, config.playersPerTeam);
    const nextHome = plan.incomingSide === 'home' ? incomingTeam : plan.home;
    const nextAway = plan.incomingSide === 'away' ? incomingTeam : plan.away;

    setDraftResult({
      homeTeam: nextHome,
      awayTeam: nextAway,
      queue: newQueue,
      waitingList: newQueue.flat(),
      homeRating: draftService.teamRating(nextHome),
      awayRating: draftService.teamRating(nextAway),
    });
    setTeamsQueue(newQueue);
    setConsecutiveWins(plan.consecutiveWins);
    setLastWinnerId(plan.lastWinner);
    setScore({ home: 0, away: 0 });
    setTimer(0); setAccumulatedTime(0); setStartTime(null);
    setMvpPlayerId(null);
    setStatus('Agendada');

    // O jogo anterior já foi finalizado no banco (botão parar / fim do tempo).
    // Não atualizar de novo: o evento realtime atrasado sobrescreveria o jogo novo.
    const nextMatch = await createMatchRecord({ match_type: matchType });
    if (nextMatch) {
      matchIdRef.current = nextMatch.id;
      setMatchId(nextMatch.id);
      await matchRepo.savePresenceBatch(nextMatch.id, buildPresencePayload(nextHome, nextAway, newQueue));
    } else {
      matchIdRef.current = previousMatchId;
      alert('Não foi possível criar o próximo jogo no servidor. Verifique a conexão.');
    }
    setActiveTab('match');
  };

  const handleNewMatch = async () => {
    // Encerra a partida atual no banco para não reabrir ao recarregar.
    // Exceção: chamada de partida agendada ainda sem sorteio. Sair dela não fecha as
    // confirmações (o organizador volta depois por "Abrir chamada").
    const stillOpenForRsvp = status === 'Agendada' && !draftResult && !bolaoState;
    if (matchId && !stillOpenForRsvp) {
      await matchRepo.update(matchId, { status: 'Finalizada', timer_started_at: null }).catch(console.error);
    }
    setDraftResult(null);
    setTeamsQueue([]);
    setConsecutiveWins(0);
    setScore({ home: 0, away: 0 });
    setTimer(0);
    setAccumulatedTime(0);
    setStartTime(null);
    setStatus('Pausada');
    setMatchId(null);
    setEvents([]);
    setComments([]);
    setMatchType('rachao');
    setSessionPhase('idle');
    setTeamAssignments({});
    setBolaoState(null);
    setNextTeamCtx(null);
    setMvpPlayerId(null);
    setTieBreakOpen(false);
    setActiveTab('attendance');
  };

  const handleAssignPlayer = (playerId: string, role: PlayerRole | null) => {
    setTeamAssignments(prev => {
      if (role === null) {
        const next = { ...prev };
        delete next[playerId];
        return next;
      }
      return { ...prev, [playerId]: role };
    });
  };

  return {
    // state
    activeTab, setActiveTab,
    allPlayers, setAllPlayers,
    selectedPlayerIds, setSelectedPlayerIds, presenceOrder, presenceTimes, schedule, openScheduledMatch,
    draftResult, setDraftResult,
    loading,
    isAddModalOpen, setIsAddModalOpen,
    isCreateMatchModalOpen, setIsCreateMatchModalOpen,
    groupId,
    sessionPhase, setSessionPhase,
    matchType, setMatchType,
    score, setScore, applyScoreChange,
    timer, setTimer,
    startTime, setStartTime,
    accumulatedTime, setAccumulatedTime,
    status, setStatus,
    matchId,
    events,
    comments,
    currentUserName,
    notification, dismissNotification,
    pushStatus, handleEnablePush, handleTestPush,
    isEventModalOpen, setIsEventModalOpen,
    selectedEventType, setSelectedEventType,
    guestPlayers, setGuestPlayers,
    guestInput, setGuestInput,
    userRole,
    editorInput, setEditorInput,
    editors, setEditors,
    teamsQueue, applyAdjustedTeams,
    consecutiveWins,
    lastWinnerId,
    teamAssignments,
    config, setConfig,
    bolaoState,
    nextTeamCtx, setNextTeamCtx,
    mvpPlayerId,
    tieBreakOpen, setTieBreakOpen,
    homeFormation, setHomeFormation,
    awayFormation, setAwayFormation,
    availableFormations,
    // repos (needed by some inline handlers)
    matchRepo,
    playerRepo,
    groupRepo,
    // actions
    fetchPlayers,
    handleSaveConfig,
    toggleTimer,
    handleAddEvent,
    handleElectMVP,
    handleAddComment,
    computeScorers,
    togglePlayerAttendance,
    handleDraft,
    handleConfirmTeams,
    handleNextMatch,
    confirmNextTeam,
    handleNewMatch,
    handleAssignPlayer,
    FIELD_TYPE_PPT,
  };
}
