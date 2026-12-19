import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import { faImage } from '@fortawesome/free-solid-svg-icons';
import { GlassCard } from '@/presentation/components/ui/GlassCard';
import { DraftResult } from '@/core/services/DraftService';
import { buildResultMessage, openWhatsApp } from '@/core/services/ShareService';
import { generateResultImage, shareResultImage } from '@/core/services/resultImage';

interface Props {
  homeTeamName: string;
  awayTeamName: string;
  homeColor: string;
  awayColor: string;
  score: { home: number; away: number };
  draftResult: DraftResult;
  mvpPlayerId: string | null;
  computeScorers: () => { name: string; team: 'home' | 'away'; goals: number }[];
  onWinner: (winner: 'home' | 'away') => void;
  onTieBreak: () => void;
  /** Empate sem desempate: os dois saem (ou, no Bolão, fica registrado o empate). */
  onDraw: () => void;
  /** 'tiebreak' = empate sempre vai para par ou ímpar / pênalti. */
  drawPolicy: 'choose' | 'tiebreak';
  isBolao?: boolean;
  /** Frase da regra para este jogo (ex.: quanto o time precisa para ficar). */
  ruleHint?: string | null;
}

export function FinishMatchOverlay({
  homeTeamName, awayTeamName, homeColor, awayColor,
  score, draftResult, mvpPlayerId,
  computeScorers, onWinner, onTieBreak, onDraw, drawPolicy, isBolao, ruleHint,
}: Props) {
  const home = homeTeamName || 'Time A';
  const away = awayTeamName || 'Time B';
  const leader: 'home' | 'away' | 'draw' =
    score.home > score.away ? 'home' : score.away > score.home ? 'away' : 'draw';
  const [correcting, setCorrecting] = React.useState(false);
  const btnMain = 'w-full py-5 bg-primary text-black font-black uppercase tracking-widest rounded-xl';
  const btnAlt = 'w-full py-4 bg-white/5 border border-white/15 text-white/80 font-black uppercase tracking-widest rounded-xl text-xs';
  const btnTie = 'w-full py-4 bg-amber-500/10 border border-amber-500/30 text-amber-400 font-black uppercase tracking-widest rounded-xl text-xs';
  return (
    <div className="fixed inset-0 z-[150] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <GlassCard className="w-full max-w-lg p-8 rounded-3xl border-primary/20 text-center">
        <p className="text-[9px] font-black uppercase tracking-[0.3em] text-white/40 mb-2">Fim de jogo</p>
        <p className="text-3xl font-black text-white uppercase tracking-tight mb-1 tabular-nums">
          <span className="text-base align-middle text-white/70 mr-2">{home}</span>
          {score.home} <span className="text-white/30">x</span> {score.away}
          <span className="text-base align-middle text-white/70 ml-2">{away}</span>
        </p>
        {ruleHint && (
          <p className="text-[10px] font-bold text-amber-300/90 mt-2 mb-1 leading-snug">{ruleHint}</p>
        )}

        <div className="grid grid-cols-1 gap-3 mt-6">
          {!correcting && leader !== 'draw' && (
            <button onClick={() => onWinner(leader)} className={btnMain}>
              Confirmar: {leader === 'home' ? home : away} venceu
            </button>
          )}

          {!correcting && leader === 'draw' && (
            isBolao ? (
              <button onClick={onDraw} className={btnMain}>Confirmar empate</button>
            ) : (
              <>
                <button onClick={onTieBreak} className={drawPolicy === 'tiebreak' ? btnMain : btnTie}>
                  Empate: desempatar (par ou ímpar / pênalti)
                </button>
                {drawPolicy === 'choose' && (
                  <button onClick={onDraw} className={btnAlt}>Empate: os dois saem</button>
                )}
              </>
            )
          )}

          {correcting ? (
            <>
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-white/40">Quem venceu de verdade?</p>
              <button onClick={() => onWinner('home')} className={btnAlt}>{home} venceu</button>
              <button onClick={() => onWinner('away')} className={btnAlt}>{away} venceu</button>
              {!isBolao && <button onClick={onTieBreak} className={btnTie}>Empate: desempatar</button>}
              <button onClick={() => setCorrecting(false)} className="text-[9px] font-black uppercase tracking-widest text-white/40 py-2">
                Voltar
              </button>
            </>
          ) : (
            <button onClick={() => setCorrecting(true)} className="text-[9px] font-black uppercase tracking-widest text-white/35 hover:text-white/60 py-1">
              Placar errado? Corrigir resultado
            </button>
          )}
        </div>

        <p className="text-[8px] font-black uppercase tracking-[0.25em] text-white/30 mt-5 mb-2">
          Compartilhar Resultado
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              const sc = computeScorers();
              openWhatsApp(buildResultMessage(
                homeTeamName || 'Time A', awayTeamName || 'Time B',
                score.home, score.away, sc,
              ));
            }}
            className="flex items-center justify-center gap-2 py-3 rounded-xl font-black uppercase tracking-[0.15em] text-[10px]"
            style={{ background: 'rgba(37,211,102,0.12)', border: '1px solid rgba(37,211,102,0.3)', color: '#25D366' }}
          >
            <FontAwesomeIcon icon={faWhatsapp} /> Texto
          </button>
          <button
            onClick={async () => {
              try {
                const mvp = mvpPlayerId
                  ? [...draftResult.homeTeam, ...draftResult.awayTeam].find(p => p.id === mvpPlayerId)?.name
                  : undefined;
                const blob = await generateResultImage({
                  homeName: homeTeamName || 'Time A',
                  awayName: awayTeamName || 'Time B',
                  homeColor,
                  awayColor,
                  homeScore: score.home,
                  awayScore: score.away,
                  scorers: computeScorers(),
                  mvpName: mvp,
                });
                await shareResultImage(blob, `${homeTeamName || 'Time A'} ${score.home} x ${score.away} ${awayTeamName || 'Time B'}`);
              } catch (e: any) {
                alert('Erro ao gerar imagem: ' + (e?.message ?? ''));
              }
            }}
            className="flex items-center justify-center gap-2 py-3 rounded-xl font-black uppercase tracking-[0.15em] text-[10px]"
            style={{ background: 'rgba(0,180,255,0.12)', border: '1px solid rgba(0,180,255,0.3)', color: '#00b4ff' }}
          >
            <FontAwesomeIcon icon={faImage} /> Imagem
          </button>
        </div>
      </GlassCard>
    </div>
  );
}
