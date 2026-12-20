'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import '../landing.css';
import './faq.css';

interface QA { q: string; a: React.ReactNode; text: string }
interface Section { id: string; title: string; lead: string; items: QA[] }

// `text` guarda a resposta em texto puro para a busca.
const qa = (q: string, text: string, a?: React.ReactNode): QA => ({ q, text, a: a ?? <p>{text}</p> });

const SECTIONS: Section[] = [
  {
    id: 'comecar', title: 'Começando',
    lead: 'O que o app faz e como colocar a primeira pelada no ar.',
    items: [
      qa('O que é o Partidas Pro?',
        'É o caderno da sua pelada: chamada por link, confirmação de presença com prioridade, sorteio de times parelhos, fila com as regras do rachão, placar e cronômetro ao vivo, súmula com gols e assistências, estatísticas da temporada e o caixa do clube com Pix.'),
      qa('Quanto custa?',
        'Criar o clube e usar o app é grátis, sem cartão.'),
      qa('Preciso instalar alguma coisa?',
        'Não. Funciona no navegador do celular ou do computador. Se quiser, instale na tela inicial: ele abre em tela cheia como um aplicativo e é assim que os avisos funcionam no iPhone.'),
      qa('Como começo?',
        'Crie sua conta, toque em Fundar novo clube, dê nome e escudo. Depois mande o link de convite no grupo do WhatsApp para a galera entrar no elenco e crie a primeira partida.'),
    ],
  },
  {
    id: 'funcoes', title: 'Clube, donos e funções',
    lead: 'Quem manda no clube e o que cada pessoa da equipe pode fazer.',
    items: [
      qa('Quais funções existem no clube?',
        'Dono: controle total e pode passar o clube para outra pessoa. Organizador: faz tudo que o dono faz. Auxiliar: cria partidas, faz a chamada, sorteia, marca gols e cuida do elenco. Tesoureiro: lança entradas e saídas, controla mensalidades e gera o Pix. Apontador: registra gols, assistências e cartões das partidas. Quem não tem função é atleta: confirma presença, acompanha ao vivo e vê as estatísticas.',
        <dl className="fq-roles">
          <div><dt>Dono</dt><dd>Controle total. É o único que pode passar o clube para outra pessoa.</dd></div>
          <div><dt>Organizador</dt><dd>Faz tudo que o dono faz: partidas, elenco, finanças, configurações e equipe.</dd></div>
          <div><dt>Auxiliar</dt><dd>Cria partidas, faz a chamada, sorteia, marca gols e cuida do elenco.</dd></div>
          <div><dt>Tesoureiro</dt><dd>Lança entradas e saídas, controla mensalidades e gera o Pix.</dd></div>
          <div><dt>Apontador</dt><dd>Registra gols, assistências e cartões das partidas pela súmula.</dd></div>
          <div><dt>Atleta</dt><dd>Sem função: confirma presença, acompanha ao vivo e vê as estatísticas.</dd></div>
        </dl>),
      qa('Como dou uma função para alguém?',
        'No clube, abra Configurações e vá em Equipe do clube. Digite o e-mail da conta da pessoa, escolha a função e toque em Adicionar. Ela entra com essa conta e já vê o clube com a função escolhida. Para trocar a função ou tirar alguém, use a lista logo abaixo.'),
      qa('Dá para ter mais de um dono?',
        'O clube tem um dono, mas você pode ter quantos organizadores quiser, e o organizador faz tudo que o dono faz. Se o dono vai sair, ele passa o clube em Configurações › Equipe do clube › Passar o clube. A nova pessoa precisa já ter conta; o dono antigo continua como organizador.'),
      qa('Qual a diferença entre função e tipo de jogador?',
        'Função é o que a pessoa pode fazer no app (organizador, tesoureiro...). Tipo de jogador é a situação dele na pelada: associado (mensalista), pagante por jogo ou convidado. O tipo define a prioridade na lista de presença e você muda na ficha do atleta.'),
    ],
  },
  {
    id: 'convites', title: 'Convites e entrada no elenco',
    lead: 'Os três links do app: entrar no clube, confirmar presença e desafiar outro time.',
    items: [
      qa('Como convido os jogadores para o clube?',
        'No painel do clube, copie o link de convite e mande no grupo. O link é permanente: serve para quantas pessoas quiser. Quem abre lê o regulamento, preenche a ficha (nome, foto, posição, telefone) e envia.'),
      qa('Preciso aprovar cada pessoa?',
        'Por padrão, sim: a ficha vira uma solicitação e aparece no painel do clube para o dono, organizadores e auxiliares aprovarem ou recusarem. Se preferir, ligue a aprovação automática em Configurações › Entradas no grupo.'),
      qa('E o link de confirmação de partida?',
        'Cada partida tem o seu. Na chamada, toque em Copiar ou Zap e mande no grupo. O jogador abre, informa o telefone ou entra com a conta e confirma com um toque. Quem é novo se cadastra ali mesmo e entra como convidado.'),
      qa('Como desafio outro time?',
        'Ao criar a partida, escolha o tipo Desafio. O app gera um link: mande para o organizador do outro time. Ele abre, dá o nome do time e aceita; o time dele é criado e ele cai no painel para chamar os próprios jogadores. A partida fica com os dois elencos.'),
    ],
  },
  {
    id: 'presenca', title: 'Confirmação de presença',
    lead: 'Quem chega primeiro entra, mas associado tem prioridade até o prazo.',
    items: [
      qa('Como o jogador confirma presença?',
        'De três jeitos: em Próximos jogos, no app, se estiver logado; pelo link de confirmação que o organizador mandou; ou informando o telefone cadastrado no clube. O nome entra na hora na chamada do organizador.'),
      qa('Em que ordem a lista fica?',
        'Associados primeiro, depois pagantes por jogo, depois convidados; dentro de cada grupo, por ordem de chegada. As vagas são o número de jogadores por time vezes dois (6 contra 6 = 12 vagas).'),
      qa('Um associado que confirma tarde tira alguém?',
        'Sim, até o prazo de prioridade (por padrão, 2 horas antes do jogo; o organizador escolhe ao criar a partida). Ele entra na frente e o último pagante ou convidado vai para a lista de espera. Depois do prazo, todo mundo entra no fim da fila, por ordem de chegada.'),
      qa('Quem fica na lista de espera joga?',
        'Joga: quem passa das vagas forma os times da fila do rachão. E se alguém das vagas desistir, o primeiro da espera sobe sozinho.'),
      qa('Como desconfirmo?',
        'Na mesma tela, toque em Não vou mais. A vaga abre na hora e o clube recebe o aviso.'),
    ],
  },
  {
    id: 'sorteio', title: 'Sorteio e modos de jogo',
    lead: 'Times parelhos com quem está nas vagas, e a fila com a regra da sua pelada.',
    items: [
      qa('Como o sorteio monta os times?',
        'Equilibra o nível de cada jogador, as posições e põe um goleiro em cada time quando há goleiros. Entram nos dois primeiros times só quem está nas vagas; a lista de espera vira os times da fila.'),
      qa('O sorteio ficou errado. Dá para mexer?',
        'Dá. Depois do sorteio, toque em Ajustar times. Toque em um jogador e depois em outro para trocar os dois de lugar, ou toque no jogador e no nome de um time para mandá-lo para lá. Salve e pronto.'),
      qa('Quais modos de jogo existem?',
        'Rachão, Desafio Progressivo, Dois ou Dez, Vira-Acaba, Revezamento e Bolão.',
        <dl className="fq-roles">
          <div><dt>Rachão</dt><dd>Quem perde sai. Você escolhe quando o vencedor também sai.</dd></div>
          <div><dt>Desafio Progressivo</dt><dd>No 1º jogo quem ganha fica; empate vai para par ou ímpar ou pênalti. Para continuar, a 2ª vitória seguida precisa de 2 gols de diferença, a 3ª de 3, e assim por diante.</dd></div>
          <div><dt>Dois ou Dez</dt><dd>Acaba com 2 gols ou 10 minutos, o que vier primeiro.</dd></div>
          <div><dt>Vira-Acaba</dt><dd>Troca de lado quando um time chega à metade dos gols e acaba quando alguém chega ao limite (ou no tempo).</dd></div>
          <div><dt>Revezamento</dt><dd>Cada time joga 2 partidas seguidas e sai, ganhando ou perdendo. No 1º jogo sai quem perde.</dd></div>
          <div><dt>Bolão</dt><dd>Vários times; quem ganha fica, quem perde 2 vezes vai para a repescagem, até sair o campeão.</dd></div>
        </dl>),
      qa('O time que chega incompleto é completado?',
        'Sim. Quando um time da fila entra com gente a menos, o app completa com quem acabou de sair, para ninguém ficar parado.'),
    ],
  },
  {
    id: 'sumula', title: 'Durante o jogo e súmula',
    lead: 'Placar, cronômetro e quem pode registrar gols e assistências.',
    items: [
      qa('Quem pode registrar gol, assistência e cartão?',
        'O dono, os organizadores e os auxiliares, pela tela da partida. O apontador registra pela súmula: quando há partida rolando, aparece para ele no painel do clube o botão Abrir súmula. Atletas e torcedores só acompanham.'),
      qa('Qualquer pessoa com o link pode marcar gol?',
        'Não. A súmula pede login e confere a função da pessoa no clube. O link público de transmissão só mostra o jogo, sem mexer em nada.'),
      qa('O cronômetro é o mesmo em todos os celulares?',
        'É. O tempo é calculado a partir do horário do servidor, então todo mundo vê o mesmo relógio, mesmo quem abre no meio do jogo.'),
      qa('Como a galera acompanha ao vivo?',
        'Compartilhe o link de transmissão da partida. Abre no navegador, sem login, com placar, cronômetro, gols e o chat da partida.'),
      qa('Como escolho o craque da partida?',
        'Ao encerrar, registre o craque na súmula. Ele conta nas estatísticas da temporada.'),
    ],
  },
  {
    id: 'estatisticas', title: 'Estatísticas',
    lead: 'Artilharia, assistências e presença guardados jogo a jogo.',
    items: [
      qa('O que o app guarda?',
        'Gols, assistências, cartões, craques, vitórias e presença de cada jogador, partida a partida. Na aba Estatísticas você vê a artilharia, os rankings e a ficha de cada atleta.'),
      qa('Dá para comparar dois jogadores?',
        'Dá. Nas estatísticas, escolha dois atletas para ver os números lado a lado.'),
    ],
  },
  {
    id: 'financas', title: 'Finanças e Pix',
    lead: 'O caixa do clube fica com dono, organizadores e tesoureiro.',
    items: [
      qa('Quem vê e quem mexe nas finanças?',
        'Dono, organizadores e tesoureiro lançam entradas e saídas, registram mensalidades e geram cobranças. Os demais membros veem só o resumo: saldo, recebido e despesas.'),
      qa('Como gero o Pix?',
        'Salve a chave Pix do clube em Configurações › Financeiro. Na aba Financeiro, o app gera o código copia e cola e o QR Code, com ou sem valor. Qualquer app de banco lê os dois.'),
      qa('Em que formato coloco a chave Pix?',
        'Do jeito que estiver: o app arruma sozinho. Telefone vira +55 com DDD, CPF e CNPJ ficam só com números, e-mail em minúsculas. Logo abaixo do campo aparece o tipo de chave que o app entendeu; se ele confundir um telefone com CPF, digite o telefone começando com +55.'),
      qa('Como cobro os mensalistas?',
        'Em Financeiro › Mensalistas, cada associado tem o botão de cobrança: ele abre o WhatsApp da pessoa com a mensagem e o Pix no valor da mensalidade. Quando ela pagar, registre o pagamento e ela sai das pendências.'),
      qa('E o rateio do campo?',
        'Escolha a partida, informe o valor total e o app divide entre quem jogou, gerando o Pix com o valor de cada um para mandar no grupo.'),
    ],
  },
  {
    id: 'avisos', title: 'Avisos no celular',
    lead: 'Partida nova, presença confirmada, vagas lotadas e desistências.',
    items: [
      qa('Que avisos o app manda?',
        'Partida nova aberta, quem confirmou ou desconfirmou presença, vagas lotadas, quem foi para a lista de espera e quem subiu dela. Eles aparecem no sininho do app e, se você ativar, como notificação no celular.'),
      qa('Como ativo no Android?',
        'Abra o app no Chrome, vá em Próximos jogos (ou na tela de confirmação) e toque em Ativar avisos neste aparelho. Permita quando o navegador perguntar. Chega mesmo com o app fechado.'),
      qa('Como ativo no iPhone?',
        'No iPhone, os avisos só funcionam com o app instalado (iOS 16.4 ou mais novo). No Safari, toque em Compartilhar, depois em Adicionar à Tela de Início. Abra o Partidas Pro pelo ícone novo e toque em Ativar avisos neste aparelho.',
        <ol className="fq-steps">
          <li>Abra o site no <strong>Safari</strong> (o iPhone exige o Safari para instalar).</li>
          <li>Toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.</li>
          <li>Abra o Partidas Pro pelo ícone novo e toque em <strong>Ativar avisos neste aparelho</strong>.</li>
        </ol>),
      qa('Ativei e não chega nada. E agora?',
        'Confira se as notificações do navegador (ou do app, no iPhone) estão permitidas nas configurações do celular e se o modo Não Perturbe está desligado. No Android, alguns aparelhos economizam bateria fechando o Chrome: tire o Chrome da economia de bateria. Se nada resolver, desative e ative de novo no app.'),
    ],
  },
  {
    id: 'problemas', title: 'Problemas comuns',
    lead: 'O que costuma dar errado e como resolver.',
    items: [
      qa('Não consigo registrar gol ou mexer na partida.',
        'Sua conta precisa ser dono, organizador, auxiliar ou apontador do clube. Peça para o dono conferir em Configurações › Equipe do clube se o e-mail cadastrado é o mesmo da sua conta.'),
      qa('Confirmei pelo telefone e não me achou.',
        'O telefone precisa ser o mesmo da sua ficha no clube. Se você ainda não está no elenco, toque em Primeira vez no clube? e se cadastre; o organizador ajusta seu tipo de jogador depois.'),
      qa('O link de convite dá página não encontrada.',
        'Peça um link novo ao organizador: ele copia de novo no painel do clube. Links copiados pela metade no WhatsApp também causam isso.'),
      qa('A tela parece desatualizada.',
        'Feche e abra o app de novo. Se instalou na tela inicial, ele se atualiza sozinho na próxima vez que abrir com internet.'),
    ],
  },
];

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function FaqPage() {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return SECTIONS;
    return SECTIONS
      .map(s => ({ ...s, items: s.items.filter(i => norm(i.q + ' ' + i.text).includes(q)) }))
      .filter(s => s.items.length > 0);
  }, [query]);

  const total = filtered.reduce((n, s) => n + s.items.length, 0);
  const searching = query.trim().length > 0;

  return (
    <div className="lp fq">
      <div className="lp-wrap">
        <div className="lp-folio">
          <span><Link href="/" className="fq-home"><b>Partidas Pro</b></Link><span className="sub"> · central de ajuda</span></span>
          <span><Link href="/dashboard" className="fq-home">Voltar ao app</Link></span>
        </div>
        <div className="lp-rule-double" />

        <header className="fq-head">
          <h1 className="lp-h2-lead lp-h1">Perguntas frequentes</h1>
          <p className="lp-dek">Como funcionam presença, sorteio, súmula, funções do clube, Pix e avisos. Procure pela palavra ou navegue pelos assuntos.</p>
          <label className="fq-search">
            <span className="fq-sr">Buscar nas perguntas</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              type="search" value={query} onChange={e => setQuery(e.target.value)}
              placeholder="Ex.: Pix, iPhone, associado"
              autoComplete="off" enterKeyHint="search"
            />
          </label>
          {searching && (
            <p className="fq-count" role="status">
              <span className="lp-num">{total}</span> {total === 1 ? 'resposta' : 'respostas'} para “{query.trim()}”
            </p>
          )}
        </header>

        <div className="fq-body">
          <nav className="fq-index" aria-label="Assuntos">
            <ol>
              {SECTIONS.map(s => {
                const n = filtered.find(f => f.id === s.id)?.items.length ?? 0;
                return (
                  <li key={s.id} className={n === 0 ? 'off' : ''}>
                    <a href={`#${s.id}`}>{s.title}<span className="lp-num">{n}</span></a>
                  </li>
                );
              })}
            </ol>
          </nav>

          <main className="fq-main">
            {filtered.length === 0 && (
              <div className="fq-empty">
                <p className="lp-h2-sm lp-h1">Nada encontrado.</p>
                <p className="lp-body">Tente outra palavra, como “presença”, “sorteio” ou “Pix”.</p>
                <button className="lp-btn lp-btn-ghost" onClick={() => setQuery('')}>Limpar busca</button>
              </div>
            )}

            {filtered.map(s => (
              <section key={s.id} id={s.id} className="fq-section">
                <div className="lp-rule-double" />
                <h2 className="lp-h2-sm lp-h1">{s.title}</h2>
                <p className="lp-body fq-lead">{s.lead}</p>
                <div className="fq-list">
                  {s.items.map(i => (
                    <details key={i.q} open={searching}>
                      <summary>
                        <span>{i.q}</span>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                      </summary>
                      <div className="fq-answer">{i.a}</div>
                    </details>
                  ))}
                </div>
              </section>
            ))}

            <section className="fq-section fq-close">
              <div className="lp-rule" />
              <h2 className="lp-h2-sm lp-h1">Não achou o que procurava?</h2>
              <p className="lp-body">Fale com o organizador do seu clube ou volte ao painel e siga pelo app.</p>
              <div className="lp-actions">
                <Link href="/dashboard" className="lp-btn lp-btn-primary">Ir para o app</Link>
                <Link href="/" className="lp-btn lp-btn-ghost">Página inicial</Link>
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
