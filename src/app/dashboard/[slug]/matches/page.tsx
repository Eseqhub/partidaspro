'use client';
export const dynamic = 'force-dynamic';

import { supabase } from '@/infra/supabase/client';
import React, { useState } from 'react';
import { MatchType } from '@/core/entities/match';
import { faTableList } from '@fortawesome/free-solid-svg-icons';
import { faPlus, faListCheck, faStopwatch, faFutbol, faGear, faBell, faBellSlash, faFlagCheckered } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Tab } from '@/presentation/components/dashboard/matches/MatchBottomNav';
import { AddPlayerModal } from '@/presentation/components/dashboard/AddPlayerModal';
import { CreateMatchModal, CreateMatchConfig } from '@/presentation/components/dashboard/CreateMatchModal';
import { NextTeamModal } from '@/presentation/components/dashboard/matches/NextTeamModal';
import { TieBreakModal } from '@/presentation/components/dashboard/matches/TieBreakModal';
import { PostMatchSummaryModal } from '@/presentation/components/dashboard/matches/PostMatchSummaryModal';
import { useParams } from 'next/navigation';

import { useMatchState } from './_components/useMatchState';
import { MatchIdleState } from './_components/MatchIdleState';
import { MatchSetupPhase } from './_components/MatchSetupPhase';
import { ActiveMatchSection } from './_components/ActiveMatchSection';
import { FinishMatchOverlay } from './_components/FinishMatchOverlay';
import { EventModal } from './_components/EventModal';
import { MatchToast } from '@/presentation/components/dashboard/matches/MatchToast';
import { modeInfo, rotationRuleFor } from '@/core/services/gameModes';
import { requiredDiffToStay } from '@/core/services/rotation';

/** Frase da regra do jogo que acabou: quem precisa de quanto para ficar. */
function stayHint(m: ReturnType<typeof useMatchState>): string | null {
  const side = m.lastWinnerId;
  if (!side || m.teamsQueue.length === 0) return null;
  const name = side === 'home' ? (m.config.homeTeamName || 'Time A') : (m.config.awayTeamName || 'Time B');
  const rule = rotationRuleFor(m.config.game_mode, m.config.rotation_rule);
  if (rule === 'revezamento') return `Revezamento: ${name} já jogou 2 seguidas e sai, seja qual for o placar.`;
  if (rule === 'two_and_out' && m.consecutiveWins >= 1) return `${name} sai mesmo se ganhar (2ª vitória seguida).`;
  const need = requiredDiffToStay(rule, m.consecutiveWins, m.config.rotation_goal_diff ?? 2);
  return need > 0 ? `Para continuar em campo, ${name} precisava vencer por ${need} gol${need > 1 ? 's' : ''} ou mais.` : null;
}

export default function MatchPage() {
  const params = useParams();
  const slug = params.slug as string;

  const m = useMatchState(slug);
  const [showSummary, setShowSummary] = useState(false);

  const isBolao = m.config.game_mode === 'Bolão' && !!m.bolaoState;

  const tabs: Tab[] = [
    { id: 'attendance', label: 'Chamada',       icon: faListCheck, hidden: isBolao },
    { id: 'bolao',      label: 'Classificação', icon: faTableList, hidden: !isBolao },
    { id: 'match',      label: 'Partida',        icon: faStopwatch },
    { id: 'stats',      label: 'Sumula',         icon: faFutbol },
    { id: 'settings',   label: 'Ajustes',        icon: faGear },
  ].filter(t => !t.hidden) as Tab[];

  const sharedAttendanceProps = {
    matchType: m.matchType as 'rachao' | 'manual' | 'desafio',
    userRole: m.userRole,
    slug,
    matchId: m.matchId,
    allPlayers: m.allPlayers,
    selectedPlayerIds: m.selectedPlayerIds,
    presenceOrder: m.presenceOrder,
    presenceTimes: m.presenceTimes,
    scheduleStart: m.schedule.start,
    deadlineHours: m.schedule.deadlineHours,
    togglePlayerAttendance: m.togglePlayerAttendance,
    setIsAddModalOpen: m.setIsAddModalOpen,
    guestInput: m.guestInput,
    setGuestInput: m.setGuestInput,
    guestPlayers: m.guestPlayers,
    setGuestPlayers: m.setGuestPlayers,
    handleDraft: m.handleDraft,
    setSelectedPlayerIds: m.setSelectedPlayerIds,
    playersPerTeam: m.config.playersPerTeam,
    availableFormations: m.availableFormations,
    homeFormation: m.homeFormation,
    awayFormation: m.awayFormation,
    homeTeamName: m.config.homeTeamName || 'Time A',
    awayTeamName: m.config.awayTeamName || 'Time B',
    onSelectHomeFormation: (id: string) => { const f = m.availableFormations.find(x => x.id === id); if (f) m.setHomeFormation(f); },
    onSelectAwayFormation: (id: string) => { const f = m.availableFormations.find(x => x.id === id); if (f) m.setAwayFormation(f); },
    teamAssignments: m.teamAssignments,
    onAssignPlayer: m.handleAssignPlayer,
    onConfirmTeams: m.handleConfirmTeams,
    onCancel: m.handleNewMatch,
    gameMode: m.config.game_mode,
    rotationRule: m.config.rotation_rule,
    rotationGoalDiff: m.config.rotation_goal_diff,
    goalLimit: m.config.goalLimit,
    onChangeMode: (patch: Record<string, any>) => m.setConfig((prev: any) => ({ ...prev, ...patch })),
    matchConfig: {
      campo:    m.config.tipo_campo || m.config.sport_type,
      gameMode: m.config.game_mode,
      duration: m.config.duration,
      homeTeamName: m.config.homeTeamName || 'Time A',
      awayTeamName: m.config.awayTeamName || 'Time B',
    },
  };

  return (
    <div className="max-w-4xl mx-auto px-3 md:px-6 pt-3 md:pt-12 pb-[200px] md:pb-12 relative font-inter">

      {/* Popup in-app de eventos/comentários ao vivo */}
      <MatchToast notification={m.notification} onDismiss={m.dismissNotification} />

      {/* Header — responsivo para qualquer tamanho de tela */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 md:mb-8">
        {/* Notificações push */}
        {m.pushStatus !== 'unsupported' ? (
          m.pushStatus === 'granted' ? (
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="flex items-center gap-1.5 px-2 py-1.5 text-[8px] font-black uppercase tracking-widest text-primary/70 whitespace-nowrap">
                <FontAwesomeIcon icon={faBell} /> Avisos ativos
              </span>
              <button
                onClick={m.handleTestPush}
                className="px-2 py-1.5 text-[8px] font-black uppercase tracking-widest text-white/40 hover:text-primary border border-white/10 hover:border-primary/30 rounded-full transition-all whitespace-nowrap"
              >
                Testar
              </button>
            </div>
          ) : (
            <button
              onClick={m.handleEnablePush}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/5 border border-white/10 text-white/60 hover:text-primary hover:border-primary/30 font-black uppercase text-[8px] tracking-widest rounded-full transition-all whitespace-nowrap min-w-0"
            >
              <FontAwesomeIcon icon={m.pushStatus === 'denied' ? faBellSlash : faBell} />
              {m.pushStatus === 'denied' ? 'Bloqueados' : 'Ativar avisos'}
            </button>
          )
        ) : <div className="min-w-0" />}

        {m.sessionPhase === 'idle' && m.userRole !== 'viewer' && (
          <button
            onClick={() => m.setIsCreateMatchModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-primary text-black font-black uppercase text-[9px] tracking-widest rounded-full shadow-lg shadow-primary/20 active:scale-95 transition-all whitespace-nowrap ml-auto"
          >
            <FontAwesomeIcon icon={faPlus} /> CRIAR PARTIDA
          </button>
        )}
        {m.sessionPhase !== 'idle' && m.userRole !== 'viewer' && (
          <button
            onClick={() => { if (confirm('Encerrar a sessão? Você poderá registrar as estatísticas dos jogadores antes de fechar.')) setShowSummary(true); }}
            className="flex items-center gap-1.5 px-4 py-2 bg-white/5 border border-red-500/30 text-red-400 font-black uppercase text-[9px] tracking-widest rounded-full hover:bg-red-500/15 transition-all whitespace-nowrap ml-auto"
          >
            <FontAwesomeIcon icon={faFlagCheckered} /> ENCERRAR
          </button>
        )}
      </div>

      {/* ── FASE 1: Idle ─────────────────────────────────────────────────── */}
      {m.sessionPhase === 'idle' && (
        <MatchIdleState
          userRole={m.userRole}
          groupId={m.groupId}
          slug={slug}
          onCreateMatch={() => m.setIsCreateMatchModalOpen(true)}
        />
      )}

      {/* ── FASE 2: Setup (pré-sorteio) ──────────────────────────────────── */}
      {m.sessionPhase === 'setup' && (
        <MatchSetupPhase {...sharedAttendanceProps} />
      )}

      {/* ── FASE 3a: Partida criada mas SEM sorteio → chamada sem scoreboard ── */}
      {m.sessionPhase === 'active' && m.matchId && !m.draftResult && (
        <MatchSetupPhase {...sharedAttendanceProps} />
      )}

      {/* ── FASE 3b: Sorteio feito → scoreboard + tabs completos ────────── */}
      {m.sessionPhase === 'active' && m.matchId && m.draftResult && (
        <ActiveMatchSection
          score={m.score}
          config={m.config}
          setConfig={m.setConfig}
          timer={m.timer}
          status={m.status}
          matchId={m.matchId}
          matchRepo={m.matchRepo}
          toggleTimer={m.toggleTimer}
          setScore={m.setScore}
          applyScoreChange={m.applyScoreChange}
          onAdjustTeams={m.applyAdjustedTeams}
          setTimer={m.setTimer}
          setStartTime={m.setStartTime}
          setAccumulatedTime={m.setAccumulatedTime}
          setStatus={m.setStatus}
          activeTab={m.activeTab}
          setActiveTab={m.setActiveTab}
          tabs={tabs}
          teamsQueue={m.teamsQueue}
          draftResult={m.draftResult}
          matchType={m.matchType}
          homeFormation={m.homeFormation}
          awayFormation={m.awayFormation}
          events={m.events}
          comments={m.comments}
          currentUserName={m.currentUserName}
          handleAddComment={m.handleAddComment}
          slug={slug}
          allPlayers={m.allPlayers}
          selectedPlayerIds={m.selectedPlayerIds}
          togglePlayerAttendance={m.togglePlayerAttendance}
          setIsAddModalOpen={m.setIsAddModalOpen}
          guestInput={m.guestInput}
          setGuestInput={m.setGuestInput}
          guestPlayers={m.guestPlayers}
          setGuestPlayers={m.setGuestPlayers}
          handleDraft={m.handleDraft}
          setSelectedPlayerIds={m.setSelectedPlayerIds}
          availableFormations={m.availableFormations}
          homeTeamName={m.config.homeTeamName || 'Time A'}
          awayTeamName={m.config.awayTeamName || 'Time B'}
          onSelectHomeFormation={(id) => { const f = m.availableFormations.find(x => x.id === id); if (f) m.setHomeFormation(f); }}
          onSelectAwayFormation={(id) => { const f = m.availableFormations.find(x => x.id === id); if (f) m.setAwayFormation(f); }}
          FIELD_TYPE_PPT={m.FIELD_TYPE_PPT}
          userRole={m.userRole}
          handleNewMatch={m.handleNewMatch}
          setSelectedEventType={m.setSelectedEventType}
          setIsEventModalOpen={m.setIsEventModalOpen}
          handleElectMVP={m.handleElectMVP}
          mvpPlayerId={m.mvpPlayerId}
          loading={m.loading}
          handleSaveConfig={m.handleSaveConfig}
          editorInput={m.editorInput}
          setEditorInput={m.setEditorInput}
          editors={m.editors}
          setEditors={m.setEditors}
          groupId={m.groupId}
          groupRepo={m.groupRepo}
          supabase={supabase}
          bolaoState={m.bolaoState}
        />
      )}

      {/* Modal de desempate */}
      {m.tieBreakOpen && m.draftResult && (
        <TieBreakModal
          homeTeamName={m.config.homeTeamName || 'Time A'}
          awayTeamName={m.config.awayTeamName || 'Time B'}
          onClose={() => m.setTieBreakOpen(false)}
          onResolve={(winner) => { m.setTieBreakOpen(false); m.handleNextMatch(winner, { tieBreak: true }); }}
        />
      )}

      {/* Modal de seleção do próximo time */}
      {m.nextTeamCtx && m.draftResult && (
        <NextTeamModal
          outgoingTeamName={m.nextTeamCtx.outgoingName}
          incomingTeam={m.nextTeamCtx.incomingTeam}
          winnerTeam={m.nextTeamCtx.plan.incomingSide === 'home' ? m.nextTeamCtx.plan.away : m.nextTeamCtx.plan.home}
          winnerTeamName={m.nextTeamCtx.plan.stayingSide
            ? (m.nextTeamCtx.plan.stayingSide === 'home' ? (m.config.homeTeamName || 'Time A') : (m.config.awayTeamName || 'Time B'))
            : 'Próximo da fila'}
          winnerLeft={m.nextTeamCtx.plan.winnerLeft || m.nextTeamCtx.winnerResult === 'draw'}
          borrowedIds={m.nextTeamCtx.plan.borrowed.map(p => p.id)}
          availablePlayers={m.nextTeamCtx.plan.queue.flat()}
          playersPerTeam={m.config.playersPerTeam}
          onConfirm={m.confirmNextTeam}
          onCancel={() => m.setNextTeamCtx(null)}
        />
      )}

      {/* Overlay de fim de partida */}
      {m.status === 'Finalizada' && m.draftResult && m.sessionPhase === 'active' && m.bolaoState?.phase !== 'done' && !m.nextTeamCtx && !m.tieBreakOpen && (
        <FinishMatchOverlay
          homeTeamName={m.config.homeTeamName}
          awayTeamName={m.config.awayTeamName}
          homeColor={m.config.homeColor}
          awayColor={m.config.awayColor}
          score={m.score}
          draftResult={m.draftResult}
          mvpPlayerId={m.mvpPlayerId}
          computeScorers={m.computeScorers}
          onWinner={(winner) => m.handleNextMatch(winner)}
          onTieBreak={() => m.setTieBreakOpen(true)}
          onDraw={() => m.handleNextMatch('draw')}
          drawPolicy={modeInfo(m.config.game_mode).drawPolicy}
          isBolao={!!m.bolaoState}
          ruleHint={m.bolaoState ? null : stayHint(m)}
        />
      )}

      {/* Modal de eventos (Gols/Cartões) */}
      {m.isEventModalOpen && m.draftResult && (
        <EventModal
          draftResult={m.draftResult}
          homeTeamName={m.config.homeTeamName}
          awayTeamName={m.config.awayTeamName}
          selectedEventType={m.selectedEventType}
          setSelectedEventType={m.setSelectedEventType}
          onAddEvent={m.handleAddEvent}
          onClose={() => m.setIsEventModalOpen(false)}
        />
      )}

      {/* Modal de adicionar jogador */}
      <AddPlayerModal
        isOpen={m.isAddModalOpen}
        onClose={() => m.setIsAddModalOpen(false)}
        onSave={async p => {
          const np = await m.playerRepo.create(p);
          if (m.groupId) m.fetchPlayers(m.groupId);
          m.setSelectedPlayerIds([...m.selectedPlayerIds, np.id]);
          m.setIsAddModalOpen(false);
        }}
        groupId={m.groupId || ''}
      />

      {/* Resumo pós-sessão */}
      {showSummary && m.matchId && m.groupId && (
        <PostMatchSummaryModal
          matchId={m.matchId}
          groupId={m.groupId}
          players={m.allPlayers.filter(p => m.selectedPlayerIds.includes(p.id))}
          events={m.events}
          teamOf={(pid) => {
            if (m.draftResult?.homeTeam.some(p => p.id === pid)) return 'home';
            if (m.draftResult?.awayTeam.some(p => p.id === pid)) return 'away';
            return 'waiting';
          }}
          onSave={() => { setShowSummary(false); m.handleNewMatch(); }}
          onSkip={() => { setShowSummary(false); m.handleNewMatch(); }}
        />
      )}

      {/* Modal de criação de partida */}
      <CreateMatchModal
        isOpen={m.isCreateMatchModalOpen}
        onClose={() => m.setIsCreateMatchModalOpen(false)}
        groupId={m.groupId || undefined}
        onCreateMatch={(cfg: CreateMatchConfig) => {
          m.setMatchType((cfg.match_type || 'rachao') as MatchType);
          m.setConfig((prev: any) => ({
            ...prev,
            duration:            cfg.duration,
            stoppage:            cfg.stoppage,
            goalLimit:           cfg.goalLimit,
            homeColor:           cfg.home_color,
            awayColor:           cfg.away_color,
            homeTeamName:        cfg.home_team_name,
            awayTeamName:        cfg.away_team_name,
            sport_type:          cfg.sport_type,
            game_mode:           cfg.game_mode,
            playersPerTeam:      cfg.playersPerTeam,
            location:            cfg.location,
            rotation_rule:       cfg.rotation_rule,
            rotation_goal_diff:  cfg.rotation_goal_diff,
            sessionEndTime:      cfg.sessionEndTime,
          }));
          // Nenhum jogador pré-selecionado: quem confirmar pelo app entra sozinho na chamada.
          m.setSelectedPlayerIds([]);
          if (cfg.match_type !== 'desafio') {
            m.openScheduledMatch({
              date: cfg.date, sessionStartTime: cfg.sessionStartTime, sessionEndTime: cfg.sessionEndTime,
              playersPerTeam: cfg.playersPerTeam, location: cfg.location, deadlineHours: cfg.priorityDeadlineHours,
              game_mode: cfg.game_mode, sport_type: cfg.sport_type, duration: cfg.duration, goalLimit: cfg.goalLimit,
              homeTeamName: cfg.home_team_name, awayTeamName: cfg.away_team_name, homeColor: cfg.home_color, awayColor: cfg.away_color,
            });
          }
          m.setSessionPhase('setup');
          m.setActiveTab('attendance');
          m.setIsCreateMatchModalOpen(false);
        }}
      />
    </div>
  );
}
