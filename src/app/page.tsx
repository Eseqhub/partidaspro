'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Player } from '@/core/entities/player';
import { draftTeams, isGoalkeeper, primaryPosition, seededRng, skillOf } from '@/core/services/teamDraft';
import './landing.css';

// ── Elenco de exemplo (fictício) ─────────────────────────────────────────────
const ROSTER: [string, string, number][] = [
  ['Paredão', 'G', 7], ['Gato', 'G', 6], ['Muralha', 'G', 6],
  ['Xerife', 'ZAG', 7], ['Torre', 'ZAG', 6], ['Bigode', 'ZAG', 5],
  ['Maestro', 'MC', 9], ['Formiga', 'VOL', 6], ['Régua', 'MC', 7], ['Pipoca', 'VOL', 5],
  ['Goleador', 'CA', 9], ['Raio', 'PE', 8], ['Canhão', 'CA', 7], ['Veneno', 'PD', 6], ['Tanque', 'CA', 5],
];

const PLAYERS: Player[] = ROSTER.map(([name, pos, skill], i) => ({
  id: `demo-${i}`,
  group_id: 'demo',
  name,
  rating: skill / 2,
  skill_level: skill,
  posicao_principal: pos,
  positions: [pos as Player['positions'][number]],
  status: 'Ativo',
  is_mensalista: false,
}));

const TEAM_NAMES = ['Colete', 'Sem colete', 'De fora'];

function draw(rng: () => number) {
  const { teams } = draftTeams(PLAYERS, { playersPerTeam: 5, mode: 'rachao', rng, attempts: 30 });
  // goleiro primeiro, depois por nível
  return teams.map(t => [...t].sort((a, b) => Number(isGoalkeeper(b)) - Number(isGoalkeeper(a)) || skillOf(b) - skillOf(a)));
}

const INITIAL = draw(seededRng(11));

function avg(team: Player[]) {
  const v = team.reduce((s, p) => s + skillOf(p), 0) / Math.max(1, team.length);
  return v.toFixed(1).replace('.', ',');
}

// ── Ícones desenhados ────────────────────────────────────────────────────────
const Arrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12h15M13 6l6 6-6 6" />
  </svg>
);
const Shuffle = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8c1.1 1.6 2.3 2.6 4.3 2.6H21M17.5 13.5 21 17l-3.5 3.5M3 17h3.5c1.3 0 2.2-.4 3-1.1M14.5 8.1c.8-.7 1.7-1.1 3-1.1H21M17.5 3.5 21 7l-3.5 3.5" />
  </svg>
);
const Swap = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
  </svg>
);

// ── Peças ────────────────────────────────────────────────────────────────────
function PlayerRow({ p, goals = 0 }: { p: Player; goals?: number }) {
  const gk = isGoalkeeper(p);
  return (
    <li className="lp-p">
      <span className={`pos${gk ? ' gk' : ''}`}>{primaryPosition(p)}</span>
      <span>
        {p.name}
        {Array.from({ length: goals }).map((_, i) => <i key={i} className="goal" role="img" aria-label="gol" />)}
      </span>
      <span className="lvl">{skillOf(p)}</span>
    </li>
  );
}

function LiveMatch() {
  const [secs, setSecs] = useState(18 * 60 + 42);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setSecs(s => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const clock = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
  const [home, away, next] = INITIAL;
  // gols do exemplo: índice do jogador → quantidade
  const homeGoals: Record<number, number> = { 1: 2, 2: 1 };
  const awayGoals: Record<number, number> = { 1: 1, 3: 1 };

  return (
    <figure className="lp-match" aria-label="Exemplo de partida ao vivo no Partidas Pro">
      <div className="lp-match-top">
        <span className="lp-live"><i aria-hidden="true" />AO VIVO · 3º JOGO</span>
        <span className="lp-clock" aria-label={`Tempo de jogo ${clock}`}>{clock}</span>
      </div>
      <div className="lp-scoreline">
        <span className="lp-team-name">{TEAM_NAMES[0]}</span>
        <span className="lp-score" aria-label="3 a 2">
          <span className="lead">3</span><span>×</span><span>2</span>
        </span>
        <span className="lp-team-name right">{TEAM_NAMES[1]}</span>
      </div>
      <div className="lp-rosters">
        <ul>{home.map((p, i) => <PlayerRow key={p.id} p={p} goals={homeGoals[i]} />)}</ul>
        <ul>{away.map((p, i) => <PlayerRow key={p.id} p={p} goals={awayGoals[i]} />)}</ul>
      </div>
      <div className="lp-balance">
        <div>nível médio <b>{avg(home)}</b></div>
        <div>nível médio <b>{avg(away)}</b></div>
      </div>
      <div className="lp-next">
        <span>Próximo:</span>
        <strong>{TEAM_NAMES[2]}</strong>
        <span>{next.map(p => p.name).join(', ')}</span>
      </div>
    </figure>
  );
}

function DrawDemo() {
  const [teams, setTeams] = useState(INITIAL);
  const [shuffling, setShuffling] = useState(false);
  const [round, setRound] = useState(1);

  const reshuffle = () => {
    if (shuffling) return;
    setShuffling(true);
    window.setTimeout(() => {
      setTeams(draw(Math.random));
      setRound(r => r + 1);
      setShuffling(false);
    }, 260);
  };

  return (
    <>
      <div className={`lp-draw${shuffling ? ' is-shuffling' : ''}`} aria-live="polite" aria-label={`Sorteio de exemplo número ${round}`}>
        {teams.map((t, i) => (
          <div key={i}>
            <h3><span>{TEAM_NAMES[i]}</span><span className="lp-tag">{t.length} jogadores</span></h3>
            <ul>{t.map(p => <PlayerRow key={p.id} p={p} />)}</ul>
            <div className="lp-draw-foot"><span>nível médio</span><b>{avg(t)}</b></div>
          </div>
        ))}
      </div>
      <div className="lp-draw-bar">
        <ul className="lp-notes">
          <li>Um goleiro em cada time</li>
          <li>Defesa, meio e ataque divididos</li>
          <li>Os craques não caem juntos</li>
        </ul>
        <button type="button" className="lp-btn lp-btn-ghost lp-btn-small" onClick={reshuffle} disabled={shuffling}>
          <Shuffle /> Sortear de novo
        </button>
      </div>
      <p className="lp-tag lp-sample">Elenco fictício · sorteio feito pelo mesmo motor do app</p>
    </>
  );
}

const SWAPS: [string, React.ReactNode][] = [
  ['Contar no grupo quem confirmou', <><b>Chamada por link.</b> Cada um confirma, a lista fecha sozinha em ordem de chegada.</>],
  ['Sortear no improviso e ouvir reclamação', <><b>Sorteio por nível, posição e goleiro.</b> Os dois lados entram parelhos.</>],
  ['Discutir quem sai depois de cada jogo', <><b>Fila com regra.</b> Ganhador fica, jogou dois sai ou desafio de gols. O app chama o próximo.</>],
  ['Parar o jogo para responder “quanto tá?”', <><b>Placar ao vivo num link.</b> Quem está de fora acompanha pelo celular.</>],
  ['Lembrar de cabeça quem pagou a caixinha', <><b>Caixinha e mensalidades anotadas.</b> Entradas, saídas e o que está pendente.</>],
  ['Esquecer quem fez gol na temporada', <><b>Artilharia e tabela automáticas.</b> Cada partida entra na conta.</>],
];

const RULES: [string, string][] = [
  ['Ganhador fica', 'Quem vence continua em campo. Quem perde vai para o fim da fila.'],
  ['Jogou dois, sai', 'Venceu duas seguidas, sai também, para ninguém ficar parado a noite toda.'],
  ['Diferença de gols', 'O vencedor só fica se ganhar por uma diferença mínima, definida por você.'],
  ['Desafio progressivo', 'Para ficar na segunda vitória precisa de 2 gols de diferença, na terceira de 3, e assim por diante.'],
];

const STANDINGS: [string, number, number, number, number][] = [
  ['Goleador', 12, 8, 2, 2], ['Maestro', 12, 7, 3, 2], ['Paredão', 11, 7, 1, 3],
  ['Raio', 12, 6, 3, 3], ['Xerife', 10, 5, 3, 2], ['Régua', 11, 5, 2, 4],
];
const SCORERS: [string, number][] = [['Goleador', 17], ['Raio', 11], ['Canhão', 9], ['Maestro', 7], ['Veneno', 5]];

const INDEX: [string, string][] = [
  ['Link de convite', 'Um link no grupo e o atleta entra no elenco com posição e nível.'],
  ['Súmula do árbitro', 'O árbitro marca gols e lances na hora, por um link.'],
  ['Partidas recorrentes', 'A pelada de toda quinta já nasce agendada.'],
  ['Regras do clube', 'As regras da pelada escritas e à vista de todo o elenco.'],
  ['Material', 'Bolas, coletes e o resto do material do clube sob controle.'],
  ['Perfil do atleta', 'Cada um vê seus jogos, gols e vitórias.'],
];

export default function Home() {
  const [edition, setEdition] = useState({ long: '', short: '' });
  useEffect(() => {
    const d = new Date();
    const short = d.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
    setEdition({ long: d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), short });
  }, []);

  const totalGames = useMemo(() => STANDINGS.map(([, j, v, e]) => ({ j, pts: v * 3 + e })), []);

  return (
    <div className="lp">
      <div className="lp-wrap">
        <div className="lp-folio">
          <span><b>Partidas Pro</b><span className="sub"> · caderno da pelada</span></span>
          <span><span className="long">{edition.long}</span><span className="short">{edition.short}</span></span>
        </div>
        <div className="lp-rule-double" />

        {/* ── Capa ─────────────────────────────────────────── */}
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <h1 className="lp-h1">Sua pelada, do sorteio ao placar.</h1>
            <p className="lp-dek">
              Chamada por link, times parelhos, fila com regra, placar ao vivo, artilharia e caixinha.
              Você organiza em minutos e passa a noite jogando.
            </p>
            <div className="lp-actions">
              <Link href="/signup" className="lp-btn lp-btn-primary">Criar meu clube grátis <Arrow /></Link>
              <Link href="/login" className="lp-btn lp-btn-ghost">Já tenho conta</Link>
            </div>
            <p className="lp-fine">Sem cartão e sem instalar nada. Funciona no navegador do celular.</p>
          </div>
          <div className="lp-hero-box">
            <LiveMatch />
            <span className="lp-tag lp-sample">Exemplo · partida e jogadores fictícios</span>
          </div>
        </section>
      </div>

      {/* ── A novela ───────────────────────────────────────── */}
      <section className="lp-section">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 className="lp-h2">Toda semana, a mesma novela.</h2>
            <p className="lp-body">O organizador vira secretário, juiz e tesoureiro ao mesmo tempo. O Partidas Pro assume a parte chata.</p>
          </div>
          <table className="lp-swap">
            <thead>
              <tr><th className="lp-tag">No grupo do zap</th><th className="lp-tag">No Partidas Pro</th></tr>
            </thead>
            <tbody>
              {SWAPS.map(([before, after]) => (
                <tr key={before}><td>{before}</td><td>{after}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Sorteio ────────────────────────────────────────── */}
      <section className="lp-section" id="sorteio">
        <div className="lp-wrap">
          <div className="lp-head lp-head-lead">
            <h2 className="lp-h2 lp-h2-lead">Times parelhos. Toda semana diferentes.</h2>
            <p className="lp-body">
              O sorteio pesa nível, posição e goleiro e testa dezenas de combinações. Entre as mais equilibradas,
              escolhe uma ao acaso. Aperte o botão e veja.
            </p>
          </div>
          <DrawDemo />
        </div>
      </section>

      {/* ── Fila ───────────────────────────────────────────── */}
      <section className="lp-section">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 className="lp-h2">Quem sai, quem entra: a regra decide.</h2>
            <p className="lp-body">Escolha a regra do revezamento ao criar a partida. No fim de cada jogo o app mostra quem sai e quem entra.</p>
          </div>
          <table className="lp-rules">
            <tbody>
              {RULES.map(([name, desc]) => (
                <tr key={name}><td>{name}</td><td>{desc}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="lp-callout">
            <Swap />
            <span>Chegou um time incompleto? O app completa com quem acabou de sair, escolhendo os jogadores que deixam o jogo mais parelho.</span>
          </p>
        </div>
      </section>

      {/* ── Temporada ──────────────────────────────────────── */}
      <section className="lp-section">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 className="lp-h2">A temporada escreve a própria tabela.</h2>
            <p className="lp-body">Cada placar e cada gol registrado vira ranking do mês, artilharia e histórico do atleta. Ninguém precisa anotar nada.</p>
          </div>
          <div className="lp-season">
            <div>
              <table className="lp-table">
                <caption>Ranking de dezembro</caption>
                <thead>
                  <tr><th>#</th><th>Jogador</th><th>J</th><th>V</th><th>E</th><th>D</th><th>Pts</th></tr>
                </thead>
                <tbody>
                  {STANDINGS.map(([name, j, v, e, d], i) => (
                    <tr key={name} className={i === 0 ? 'top' : undefined}>
                      <td>{i + 1}</td><td>{name}</td><td>{j}</td><td>{v}</td><td>{e}</td><td>{d}</td>
                      <td className="pts">{totalGames[i].pts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <table className="lp-table">
                <caption>Artilharia</caption>
                <thead><tr><th>#</th><th>Jogador</th><th>Gols</th></tr></thead>
                <tbody>
                  {SCORERS.map(([name, g], i) => (
                    <tr key={name} className={i === 0 ? 'top' : undefined}>
                      <td>{i + 1}</td><td>{name}</td><td className="pts">{g}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="lp-tag lp-sample">Exemplo · números fictícios</p>
        </div>
      </section>

      {/* ── Índice ─────────────────────────────────────────── */}
      <section className="lp-section">
        <div className="lp-wrap">
          <div className="lp-head">
            <h2 className="lp-h2 lp-h2-sm">E o resto que a pelada pede.</h2>
          </div>
          <dl className="lp-index">
            {INDEX.map(([t, d]) => (
              <div key={t}><dt>{t}</dt><dd>{d}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Fechamento ─────────────────────────────────────── */}
      <section className="lp-close">
        <div className="lp-wrap lp-close-grid">
          <h2 className="lp-h1">Chega de grupo do zap.</h2>
          <div className="lp-close-side">
            <ol className="lp-steps">
              <li>Crie o clube</li>
              <li>Mande o link no grupo</li>
              <li>Faça a chamada e sorteie</li>
            </ol>
            <Link href="/signup" className="lp-btn lp-btn-primary">Criar meu clube grátis <Arrow /></Link>
            <p className="lp-fine">Leva uns 2 minutos. Sem cartão de crédito.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
