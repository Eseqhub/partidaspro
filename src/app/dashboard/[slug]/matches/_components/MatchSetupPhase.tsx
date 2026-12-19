import React from 'react';
import { Player } from '@/core/entities/player';
import { Formation } from '@/presentation/components/dashboard/TacticalBoardV2/formations';
import type { PresenceList } from '@/core/services/presenceQueue';
import { AttendanceTab } from '@/presentation/components/dashboard/matches/tabs/AttendanceTab';
import { TeamAssignmentTab, PlayerRole } from '@/presentation/components/dashboard/matches/tabs/TeamAssignmentTab';
import { PLAY_MODES, modeInfo } from '@/core/services/gameModes';

interface Props {
  matchType: 'rachao' | 'manual' | 'desafio';
  userRole: string;
  slug: string;
  matchId: string | null;
  matchConfig?: { campo?: string; gameMode?: string; duration?: number; homeTeamName?: string; awayTeamName?: string };
  allPlayers: Player[];
  selectedPlayerIds: string[];
  togglePlayerAttendance: (id: string) => void;
  setIsAddModalOpen: (open: boolean) => void;
  guestInput: string;
  setGuestInput: (val: string) => void;
  guestPlayers: string[];
  setGuestPlayers: (players: string[]) => void;
  handleDraft: () => void;
  setSelectedPlayerIds: (ids: string[]) => void;
  playersPerTeam: number;
  availableFormations: Formation[];
  homeFormation: Formation;
  awayFormation: Formation;
  homeTeamName: string;
  awayTeamName: string;
  onSelectHomeFormation: (id: string) => void;
  onSelectAwayFormation: (id: string) => void;
  teamAssignments: Record<string, PlayerRole>;
  onAssignPlayer: (playerId: string, role: PlayerRole | null) => void;
  onConfirmTeams: () => void;
  onCancel: () => void;
  /** Modo de jogo e regra de rotação, editáveis antes do sorteio. */
  gameMode?: string;
  rotationRule?: string;
  rotationGoalDiff?: number;
  goalLimit?: number;
  onChangeMode?: (patch: { game_mode?: string; rotation_rule?: string; rotation_goal_diff?: number; goalLimit?: number; duration?: number }) => void;
  presenceOrder?: PresenceList;
  presenceTimes?: Record<string, string>;
  scheduleStart?: string | null;
  deadlineHours?: number;
}

export function MatchSetupPhase({
  matchType, userRole, slug, matchId,
  allPlayers, selectedPlayerIds, togglePlayerAttendance, setIsAddModalOpen,
  guestInput, setGuestInput, guestPlayers, setGuestPlayers,
  handleDraft, setSelectedPlayerIds, playersPerTeam,
  availableFormations, homeFormation, awayFormation,
  homeTeamName, awayTeamName, onSelectHomeFormation, onSelectAwayFormation,
  teamAssignments, onAssignPlayer, onConfirmTeams, onCancel,
  matchConfig, gameMode, rotationRule, rotationGoalDiff, goalLimit, onChangeMode,
  presenceOrder, presenceTimes, scheduleStart, deadlineHours,
}: Props) {
  const info = modeInfo(gameMode);
  const sel: React.CSSProperties = {
    width: '100%', padding: '10px 12px', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#fff', fontSize: 11, fontWeight: 800, outline: 'none', colorScheme: 'dark',
  };
  const lbl: React.CSSProperties = { display: 'block', fontSize: 8, fontWeight: 900, textTransform: 'uppercase',
    letterSpacing: '0.2em', color: 'rgba(255,255,255,0.4)', marginBottom: 5 };
  return (
    <div className="space-y-4">

      {/* Modo de jogo: ainda dá para trocar antes do sorteio */}
      {matchType === 'rachao' && onChangeMode && (
        <div style={{ padding: 12, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.02)', borderRadius: 10,
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10 }}>
          <div>
            <label style={lbl}>Modo de jogo</label>
            <select style={sel} value={info.mode} aria-label="Modo de jogo"
              onChange={e => {
                const next = modeInfo(e.target.value);
                onChangeMode({ game_mode: next.mode, goalLimit: next.defaultGoalLimit, duration: next.defaultDuration });
              }}>
              {PLAY_MODES.map(m => <option key={m.mode} value={m.mode}>{m.label}</option>)}
            </select>
          </div>
          {info.choosesRotation && (
            <div>
              <label style={lbl}>Quando o vencedor sai</label>
              <select style={sel} aria-label="Regra de rotação"
                value={rotationRule === 'winner_stays' || rotationRule === 'goal_diff' ? rotationRule : 'two_and_out'}
                onChange={e => onChangeMode({ rotation_rule: e.target.value })}>
                <option value="winner_stays">Ganhador fica (sempre)</option>
                <option value="two_and_out">Ganhou 2 seguidas, sai</option>
                <option value="goal_diff">Só fica quem vence por X gols</option>
              </select>
            </div>
          )}
          {info.choosesRotation && rotationRule === 'goal_diff' && (
            <div>
              <label style={lbl}>Diferença mínima para ficar</label>
              <input type="number" min={1} max={10} style={sel} value={rotationGoalDiff ?? 2}
                onChange={e => onChangeMode({ rotation_goal_diff: Math.max(1, +e.target.value || 1) })} />
            </div>
          )}
          {info.goalEnd !== 'none' && (
            <div>
              <label style={lbl}>{info.goalEnd === 'vira_acaba' ? 'Acaba com (gols) · vira na metade' : 'Acaba com (gols)'}</label>
              <input type="number" min={1} max={20} style={sel} value={goalLimit || info.defaultGoalLimit}
                onChange={e => onChangeMode({ goalLimit: Math.max(1, +e.target.value || 1) })} />
            </div>
          )}
          <p style={{ gridColumn: '1 / -1', fontSize: 10, color: 'rgba(255,255,255,0.5)', lineHeight: 1.45, fontWeight: 600 }}>
            {info.description}
          </p>
        </div>
      )}

      {/* Resumo da configuração da partida */}
      {matchConfig && (matchConfig.campo || matchConfig.gameMode) && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8,
          padding: '10px 14px', background: 'rgba(204,255,0,0.04)',
          border: '1px solid rgba(204,255,0,0.15)', borderRadius: 10,
        }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 8, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.15em', color: 'rgba(255,255,255,0.25)' }}>
              Partida:
            </span>
            {[matchConfig.campo, matchConfig.gameMode, matchConfig.duration ? `${matchConfig.duration}min` : null]
              .filter(Boolean).map((v, i) => (
                <span key={i} style={{ fontSize: 8, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em',
                  padding: '2px 7px', background: 'rgba(204,255,0,0.1)', border: '1px solid rgba(204,255,0,0.2)',
                  color: '#ccff00', borderRadius: 4 }}>
                  {v}
                </span>
              ))}
          </div>
          <button onClick={onCancel}
            style={{ fontSize: 8, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.15em',
              color: 'rgba(239,68,68,0.5)', background: 'none', border: 'none', cursor: 'pointer' }}>
            CANCELAR
          </button>
        </div>
      )}

      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          <span className="text-[9px] font-black uppercase tracking-widest text-primary">
            {matchType === 'manual' ? 'ESCALANDO TIMES' : 'SELECIONANDO JOGADORES'}
          </span>
        </div>
        {!matchConfig && (
          <button
            onClick={onCancel}
            className="text-[9px] font-black uppercase tracking-widest text-white/30 hover:text-white/60 transition-colors"
          >
            CANCELAR
          </button>
        )}
      </div>

      {matchType !== 'manual' && (
        <AttendanceTab
          allPlayers={allPlayers}
          selectedPlayerIds={selectedPlayerIds}
          togglePlayerAttendance={togglePlayerAttendance}
          setIsAddModalOpen={setIsAddModalOpen}
          slug={slug}
          matchId={matchId}
          guestInput={guestInput}
          setGuestInput={setGuestInput}
          guestPlayers={guestPlayers}
          setGuestPlayers={setGuestPlayers}
          handleDraft={handleDraft}
          userRole={userRole}
          matchType="rachao"
          setSelectedPlayerIds={setSelectedPlayerIds}
          playersPerTeam={playersPerTeam}
          homeFormations={availableFormations}
          awayFormations={availableFormations}
          homeFormationId={homeFormation.id}
          awayFormationId={awayFormation.id}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
          onSelectHomeFormation={onSelectHomeFormation}
          onSelectAwayFormation={onSelectAwayFormation}
          presenceOrder={presenceOrder}
          presenceTimes={presenceTimes}
          scheduleStart={scheduleStart}
          deadlineHours={deadlineHours}
        />
      )}

      {matchType === 'manual' && (
        <TeamAssignmentTab
          allPlayers={allPlayers}
          homeTeamName={homeTeamName}
          awayTeamName={awayTeamName}
          assignments={teamAssignments}
          onAssign={onAssignPlayer}
          onConfirm={onConfirmTeams}
          userRole={userRole}
        />
      )}
    </div>
  );
}
