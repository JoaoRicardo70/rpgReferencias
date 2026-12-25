// ==========================================
// 🌀 ILUSÕES (Genjutsu) — regras puras. Um Genjutsu engana os Sentidos do alvo mexendo nas Energias dele. Normalmente o alvo não sabe.
// Pode ser marcado com `genjutsu: { rank 1-10, sentidos }` em três lugares, e cada um dura de um jeito:
//   • Poder/Habilidade inteiro → enquanto o Poder estiver ligado;
//   • uma Forma de um Poder    → enquanto essa Forma estiver ligada;
//   • Técnica elemental        → até ser quebrado ou o Mestre encerrar (a Maestria fica em `genjutsu.maestria`);
//   • Habilidade dentro de um Poder (core/habilidadesPoder.js) → enquanto o Poder estiver ligado; se ela dispensa ativar
//     (`semPoderLigado`), até ser quebrado ou o Mestre encerrar.
//
// Aplicação:
//   • alvo NÃO sabe que alguém tenta → cai sozinho (sem disputa);
//   • alvo sabe → teste de Sabedoria contra a CD da ilusão (o Mestre confere o resultado no painel).
// Detecção (efeitos da própria técnica, como as Reações e a Identificação):
//   • `detectar_ilusao`      (estilo Instinto Superior) → percebe NA HORA que há algo errado, sem saber o quê;
//   • `detectar_ilusao_dano` (estilo Instinto Bestial)  → percebe depois de LEVAR DANO (da ilusão ou de quem a aplicou).
//   • Genjutsu sutil (`genjutsu.concentracao: true`) → nem a detecção na hora percebe sozinha: o alvo precisa SE CONCENTRAR (aoSeConcentrar).
//   O valor do efeito é o NÍVEL da detecção (1 a 10). Efeito ativo só vale com a técnica LIGADA; com Maestria 100% vale sempre.
// Ter detecção não é imunidade: a força do Genjutsu (Rank + Maestria + vantagem de Poder do usuário) disputa a da detecção.
// A ilusão fica em `cenario.ilusoes[id]` (a mesa inteira lê; só a TELA esconde — ver o painel do Mestre e IlusaoAviso).
// ==========================================

export const RANK_MIN = 1;
export const RANK_MAX = 10;
export const MAESTRIA_PASSIVA = 100;
export const ATRIBUTO_DETECTA_IMEDIATO = 'detectar_ilusao';
export const ATRIBUTO_DETECTA_APOS_DANO = 'detectar_ilusao_dano';
export const LIMITE_ILUSOES = 30;
export const LIMITE_ALVOS_ILUSAO = 12;

export const SENTIDOS = [
    { id: 'visao', nome: 'Visão', icone: '👁️' },
    { id: 'audicao', nome: 'Audição', icone: '👂' },
    { id: 'tato', nome: 'Tato', icone: '✋' },
    { id: 'olfato', nome: 'Olfato', icone: '👃' },
    { id: 'paladar', nome: 'Paladar', icone: '👅' }
];

// Estados de um alvo dentro de uma ilusão.
export const ESTADO_PENDENTE = 'pendente'; // sabia da tentativa: falta o teste de Sabedoria
export const ESTADO_OCULTA = 'oculta'; // enganado e sem saber
export const ESTADO_DETECTADA = 'detectada'; // sabe que há algo errado (ainda sob efeito)
export const ESTADO_QUEBRADA = 'quebrada'; // livre da ilusão
export const ESTADO_RESISTIU = 'resistiu'; // passou no teste, nunca foi enganado
const ESTADOS = [ESTADO_PENDENTE, ESTADO_OCULTA, ESTADO_DETECTADA, ESTADO_QUEBRADA, ESTADO_RESISTIU];
export const ESTADOS_FINAIS = [ESTADO_QUEBRADA, ESTADO_RESISTIU];

const limitar = (n, min, max) => Math.min(max, Math.max(min, n));
const numero = (v, padrao = 0) => { const n = Number(v); return Number.isFinite(n) ? n : padrao; };

export const rotuloSentido = (id) => { const s = SENTIDOS.find(x => x.id === id); return s ? `${s.icone} ${s.nome}` : String(id || ''); };

export function normalizarSentidos(lista) {
    const marcados = new Set((Array.isArray(lista) ? lista : []).map(x => String(x || '').trim().toLowerCase()));
    return SENTIDOS.filter(s => marcados.has(s.id)).map(s => s.id);
}

// Lê o `genjutsu` de uma técnica: { rank, sentidos, maestria?, concentracao? } ou null (não é Genjutsu).
export function normalizarGenjutsu(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const temMaestria = bruto.maestria !== undefined && bruto.maestria !== null && String(bruto.maestria).trim() !== '';
    return {
        rank: limitar(Math.round(numero(bruto.rank, RANK_MIN)), RANK_MIN, RANK_MAX),
        sentidos: normalizarSentidos(bruto.sentidos),
        ...(temMaestria ? { maestria: limitar(numero(bruto.maestria), 0, 100) } : {}),
        ...(bruto.concentracao === true ? { concentracao: true } : {})
    };
}

export const ORIGEM_PODER = 'poder';
export const ORIGEM_FORMA = 'forma';
export const ORIGEM_TECNICA = 'tecnica';
export const ORIGEM_LIVRE = 'livre'; // Habilidade que não depende de o Poder estar ligado
export const duraAteQuebrar = (origem) => origem === ORIGEM_TECNICA || origem === ORIGEM_LIVRE;

// Tudo o que a ficha tem de Genjutsu, no formato que `criarIlusao` recebe:
// { chave, origem, id (do Poder ou da Técnica), formaId, nome, genjutsu, maestria, ligado }.
export function listarGenjutsus(ficha) {
    const saida = [];
    const listaDe = (v) => (Array.isArray(v) ? v : []).filter(Boolean);
    const poderesDaFicha = listaDe(ficha && ficha.poderes);
    listaDe(ficha && ficha.poderes).forEach((p) => {
        // 🎯 Habilidade de uso direto (core/usoDireto.js) nunca fica ligada: vale enquanto o Poder que ela exige estiver ligado
        // (como as antigas Habilidades de dentro do Poder) ou, sem esse requisito, dura até ser quebrada.
        if (ehGenjutsu(p) && p.uso === 'direto') {
            const req = listaDe(p.requisitos && !Array.isArray(p.requisitos) ? Object.values(p.requisitos) : p.requisitos).find(r => r.tipo === 'ligado' && r.ref && r.ref.tipo === 'poder');
            const mae = req ? (poderesDaFicha.find(x => req.ref.id !== undefined && String(x.id) === String(req.ref.id)) || poderesDaFicha.find(x => req.ref.nome && String(x.nome || '').trim().toLowerCase() === String(req.ref.nome).trim().toLowerCase())) : null;
            if (mae) saida.push({ chave: `d:${p.id}`, origem: ORIGEM_PODER, id: mae.id, formaId: '', nome: `${mae.nome || 'Poder'} › ${p.nome || 'Habilidade'}`, genjutsu: p.genjutsu, maestria: maestriaDa(mae), ligado: mae.ativa === true });
            else saida.push({ chave: `d:${p.id}`, origem: ORIGEM_LIVRE, id: p.id, formaId: '', nome: String(p.nome || 'Genjutsu'), genjutsu: p.genjutsu, maestria: maestriaDa(p), ligado: true });
        } else if (ehGenjutsu(p)) saida.push({ chave: String(p.id), origem: ORIGEM_PODER, id: p.id, formaId: '', nome: String(p.nome || 'Genjutsu'), genjutsu: p.genjutsu, maestria: maestriaDa(p), ligado: p.ativa === true });
        listaDe(p.habilidades && !Array.isArray(p.habilidades) ? Object.values(p.habilidades) : p.habilidades).forEach((h) => {
            if (!ehGenjutsu(h) || !h.id) return;
            const livre = h.semPoderLigado === true;
            saida.push({ chave: `h:${p.id}:${h.id}`, origem: livre ? ORIGEM_LIVRE : ORIGEM_PODER, id: p.id, formaId: '', nome: `${p.nome || 'Poder'} › ${h.nome || 'Habilidade'}`, genjutsu: h.genjutsu, maestria: maestriaDa(p), ligado: livre || p.ativa === true });
        });
        listaDe(p.formas).forEach((f) => {
            if (!ehGenjutsu(f) || f.id === undefined) return;
            saida.push({ chave: `f:${p.id}:${f.id}`, origem: ORIGEM_FORMA, id: p.id, formaId: String(f.id), nome: `${p.nome || 'Poder'} › ${f.nome || 'Forma'}`, genjutsu: f.genjutsu, maestria: maestriaDa(p), ligado: String(p.formaAtivaId ?? '') === String(f.id) });
        });
    });
    listaDe(ficha && ficha.ataquesElementais).forEach((t) => {
        const g = normalizarGenjutsu(t.genjutsu);
        if (!g) return;
        saida.push({ chave: `t:${t.id}`, origem: ORIGEM_TECNICA, id: t.id, formaId: '', nome: String(t.nome || 'Técnica'), genjutsu: t.genjutsu, maestria: g.maestria ?? maestriaDa(t), ligado: true });
    });
    return saida;
}
export const ehGenjutsu = (tecnica) => !!(tecnica && normalizarGenjutsu(tecnica.genjutsu));

export const maestriaDa = (tecnica) => limitar(numero(tecnica && tecnica.maestria), 0, 100);

// ---------- Forças ----------
// Escala única (pontos): Rank/Nível x10 (10 a 100) + Maestria x0,5 (0 a 50) +/- vantagem de Poder (até 30).
export const forcaBaseGenjutsu = (rank, maestria) => limitar(Math.round(numero(rank, RANK_MIN)), RANK_MIN, RANK_MAX) * 10 + limitar(numero(maestria), 0, 100) * 0.5;
export const forcaBaseDeteccao = (nivel, maestria) => limitar(Math.round(numero(nivel)), 0, RANK_MAX) * 10 + limitar(numero(maestria), 0, 100) * 0.5;

// Vantagem de Poder do USUÁRIO sobre o ALVO, em pontos (escala logarítmica: dez vezes mais Poder = +15). Poder desconhecido = 0.
export function bonusDePoder(poderUsuario, poderAlvo) {
    const a = Number(poderUsuario);
    const d = Number(poderAlvo);
    if (!(a > 0) || !(d > 0)) return 0;
    return limitar(15 * Math.log10(a / d), -30, 30);
}

// CD do teste de Sabedoria do alvo que sabe da tentativa (8 a 30).
export const cdDoTeste = (forca) => limitar(Math.round(8 + (numero(forca) - 10) * (22 / 140)), 8, 30);

// Chance (%) de o USUÁRIO manter a ilusão ao levar Dano: depende do Rank e da Maestria dele (5 a 95).
export const chanceManterAoLevarDano = (rank, maestria) => limitar(Math.round(numero(maestria) * 0.6 + numero(rank) * 4), 5, 95);

// ---------- Detecção do alvo ----------
// { imediata, aposDano }: cada um null ou { nivel, maestria, nome, passiva }. Efeito passivo vale sempre; ativo só com a técnica LIGADA
// ou com Maestria 100% (domínio completo = detecta sozinho). Escolhe a técnica de maior força de cada tipo.
export function getDeteccoesIlusao(ficha) {
    const r = { imediata: null, aposDano: null };
    const tecnicas = [...(Array.isArray(ficha && ficha.poderes) ? ficha.poderes : []), ...(Array.isArray(ficha && ficha.habilidades) ? ficha.habilidades : [])];
    const considerar = (chave, t, e, passiva) => {
        const nivel = limitar(numero(parseFloat(e.valor)), 0, RANK_MAX);
        if (!(nivel > 0)) return;
        const cand = { nivel, maestria: maestriaDa(t), nome: String(t.nome || '').trim(), passiva };
        if (!r[chave] || forcaBaseDeteccao(cand.nivel, cand.maestria) > forcaBaseDeteccao(r[chave].nivel, r[chave].maestria)) r[chave] = cand;
    };
    tecnicas.forEach((t) => {
        if (!t) return;
        const dominio = maestriaDa(t) >= MAESTRIA_PASSIVA;
        const lidos = [
            ...(Array.isArray(t.efeitosPassivos) ? t.efeitosPassivos.map(e => [e, true]) : []),
            ...(Array.isArray(t.efeitos) && (t.ativa === true || dominio) ? t.efeitos.map(e => [e, dominio && t.ativa !== true]) : [])
        ];
        lidos.forEach(([e, passiva]) => {
            if (!e) return;
            if (e.atributo === ATRIBUTO_DETECTA_IMEDIATO) considerar('imediata', t, e, passiva);
            if (e.atributo === ATRIBUTO_DETECTA_APOS_DANO) considerar('aposDano', t, e, passiva);
        });
    });
    return r;
}

// A força da ilusão contra a detecção do alvo. `detecta` = a detecção do alvo é pelo menos tão forte quanto a ilusão.
export function disputarDeteccao({ rank, maestria, poderUsuario, poderAlvo, deteccoes }) {
    const bonus = bonusDePoder(poderUsuario, poderAlvo);
    const forca = forcaBaseGenjutsu(rank, maestria) + bonus;
    const contra = (d) => {
        if (!d) return null;
        const forcaDeteccao = forcaBaseDeteccao(d.nivel, d.maestria) - bonus;
        return { forca: forcaDeteccao, detecta: forca <= forcaDeteccao, nome: d.nome };
    };
    return { forca, bonus, cd: cdDoTeste(forca), imediata: contra(deteccoes && deteccoes.imediata), aposDano: contra(deteccoes && deteccoes.aposDano) };
}

// ---------- A ilusão em andamento ----------
function idNovo() { return `il_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`; }

// `poder`: um Poder da ficha ou um item de `listarGenjutsus`. `alvos`: [{ nome, ciente, poder, deteccoes }]. Devolve o registro a gravar em cenario.ilusoes[id] (sem campos undefined).
export function criarIlusao({ usuario, poder, poderUsuario, alvos, agora = Date.now() }) {
    const g = normalizarGenjutsu(poder && poder.genjutsu);
    if (!g) return null;
    const maestria = g.maestria ?? maestriaDa(poder);
    const origem = poder.origem === ORIGEM_FORMA || duraAteQuebrar(poder.origem) ? poder.origem : '';
    const lista = (Array.isArray(alvos) ? alvos : []).filter(a => a && a.nome).slice(0, LIMITE_ALVOS_ILUSAO).map((a) => {
        const d = disputarDeteccao({ rank: g.rank, maestria, poderUsuario, poderAlvo: a.poder, deteccoes: a.deteccoes });
        const detectaNaHora = !g.concentracao && !!(d.imediata && d.imediata.detecta);
        const detectaDepois = !!(d.aposDano && d.aposDano.detecta);
        return {
            nome: String(a.nome),
            estado: a.ciente ? ESTADO_PENDENTE : (detectaNaHora ? ESTADO_DETECTADA : ESTADO_OCULTA),
            cd: d.cd,
            ...(detectaNaHora ? { notaNaHora: true } : {}),
            ...(detectaDepois ? { notaAposDano: true } : {}),
            ...(!a.ciente && detectaNaHora ? { via: 'instinto' } : {})
        };
    });
    if (lista.length === 0) return null;
    return {
        id: idNovo(),
        usuario: String(usuario || ''),
        poderId: poder.id === undefined ? '' : String(poder.id),
        poderNome: String(poder.nome || 'Genjutsu'),
        ...(origem ? { origem } : {}),
        ...(origem === ORIGEM_FORMA ? { formaId: String(poder.formaId ?? '') } : {}),
        rank: g.rank,
        maestria,
        ...(g.concentracao ? { concentracao: true } : {}),
        sentidos: g.sentidos,
        criadoEm: agora,
        alvos: lista
    };
}

const trocar = (il, nome, fn) => {
    let mudou = false;
    const alvos = (il.alvos || []).map((a) => {
        if (a.nome !== nome) return a;
        const nova = fn(a);
        if (nova && nova !== a) mudou = true;
        return nova || a;
    });
    return mudou ? { ...il, alvos } : il;
};
const semNota = (a) => { const { notaNaHora, notaAposDano, ...resto } = a; return resto; };

// O alvo que sabia da tentativa fez o teste: passou = resistiu; falhou = foi enganado (e a detecção "na hora" dele, se vencer, avisa já).
export function resolverTeste(il, nome, passou) {
    return trocar(il, nome, (a) => {
        if (a.estado !== ESTADO_PENDENTE) return null;
        if (passou) return { ...a, estado: ESTADO_RESISTIU };
        return a.notaNaHora ? { ...a, estado: ESTADO_DETECTADA, via: 'instinto' } : { ...a, estado: ESTADO_OCULTA };
    });
}

// O alvo levou Dano: com detecção "após dano" que venceu a ilusão, ele percebe que há algo errado.
export function aoAlvoLevarDano(il, nome) {
    return trocar(il, nome, (a) => (a.estado === ESTADO_OCULTA && a.notaAposDano ? { ...a, estado: ESTADO_DETECTADA, via: 'dano' } : null));
}

// O alvo se concentrou (gastou a Ação): a detecção "na hora" que ele tem AGORA enfrenta a ilusão, inclusive a sutil. Venceu = percebe.
export function aoSeConcentrar(il, nome, { poderUsuario, poderAlvo, deteccoes } = {}) {
    const d = disputarDeteccao({ rank: il.rank, maestria: il.maestria, poderUsuario, poderAlvo, deteccoes: { imediata: deteccoes && deteccoes.imediata } });
    if (!d.imediata || !d.imediata.detecta) return il;
    return trocar(il, nome, (a) => (a.estado === ESTADO_OCULTA ? { ...a, estado: ESTADO_DETECTADA, via: 'concentracao' } : null));
}

// O alvo desconfiou e fez o teste de Percepção (Sabedoria): passou = percebe.
export function resolverDesconfianca(il, nome, passou) {
    return trocar(il, nome, (a) => (a.estado === ESTADO_OCULTA && passou ? { ...a, estado: ESTADO_DETECTADA, via: 'percepcao' } : null));
}

// Mestre marca à mão que o alvo percebeu.
export function revelarAlvo(il, nome) {
    return trocar(il, nome, (a) => (a.estado === ESTADO_OCULTA || a.estado === ESTADO_PENDENTE ? { ...semNota(a), estado: ESTADO_DETECTADA, via: 'mestre' } : null));
}

export function quebrarAlvo(il, nome) {
    return trocar(il, nome, (a) => (ESTADOS_FINAIS.includes(a.estado) ? null : { ...semNota(a), estado: ESTADO_QUEBRADA }));
}

export function quebrarTodos(il) {
    return (il.alvos || []).reduce((acc, a) => quebrarAlvo(acc, a.nome), il);
}

export const alvoAfetado = (a) => !!a && (a.estado === ESTADO_OCULTA || a.estado === ESTADO_DETECTADA || a.estado === ESTADO_PENDENTE);
export const ilusaoAcabou = (il) => !il || (il.alvos || []).every(a => !alvoAfetado(a));

// O usuário continua sustentando a ilusão? Poder: ligado. Forma: essa Forma ligada. Técnica elemental: dura até quebrarem/encerrarem.
export function ilusaoMantida(il, fichaUsuario) {
    if (!il || !fichaUsuario) return false;
    if (duraAteQuebrar(il.origem)) return true;
    const p = (fichaUsuario.poderes || []).find(x => x && String(x.id) === String(il.poderId));
    if (il.origem === ORIGEM_FORMA) return !!(p && il.formaId && String(p.formaAtivaId ?? '') === String(il.formaId));
    return !!(p && p.ativa === true);
}

// ---------- O que cada um enxerga ----------
// Alvos que enxergam o aviso: só quem está sob efeito E percebeu. (Quem ainda está enganado não vê NADA.)
// `personagens` (nome -> ficha): a ilusão só vale enquanto o usuário a sustenta (ver `ilusaoMantida`).
export function avisosDoAlvo(ilusoes, nome, personagens) {
    const lista = ilusoes && typeof ilusoes === 'object' ? Object.values(ilusoes) : [];
    return lista.filter(il => il && ilusaoMantida(il, (personagens || {})[il.usuario]) && (il.alvos || []).some(a => a.nome === nome && a.estado === ESTADO_DETECTADA)).map(il => ({ id: il.id }));
}

export function normalizarMapaIlusoes(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return {};
    const saida = {};
    Object.entries(bruto).forEach(([id, il]) => {
        if (!il || typeof il !== 'object') return;
        const alvos = (Array.isArray(il.alvos) ? il.alvos : Object.values(il.alvos || {})).filter(a => a && a.nome && ESTADOS.includes(a.estado));
        saida[id] = { ...il, id, alvos, sentidos: normalizarSentidos(il.sentidos) };
    });
    return saida;
}

export function descreverSentidos(lista) {
    const l = normalizarSentidos(lista);
    return l.length ? l.map(rotuloSentido).join(' · ') : 'sentidos não definidos';
}

// ==========================================
// 🗺️ ETAPA 2 — o Mapa e os sentidos do alvo enganado
// Cada ilusão pode ter `mapa` (efeitos no Mapa DESTE alvo, por id) e `mensagens` (coisas que ele "ouve/vê/sente", por id).
// Só quem está enganado (oculta ou detectada) com o Poder do usuário LIGADO vê o Mapa alterado; o Mestre nunca.
//   esconder : o personagem `quem` não aparece no Mapa dele;
//   deslocar : `quem` aparece em (x, y) em vez de onde está;
//   fantasma : aparece uma figura que não existe (`nome`, com o rosto de `imitar`, se houver) em (x, y).
// A figura falsa leva uma marca invisível no fim do nome (MARCA_FANTASMA): nada é gravado em fichas com essa marca.
// ==========================================
export const MARCA_FANTASMA = String.fromCharCode(0x200b);
export const TIPOS_EFEITO_MAPA = ['esconder', 'deslocar', 'fantasma', 'vida'];
export const LIMITE_EFEITOS_MAPA = 12;
export const LIMITE_MENSAGENS_ILUSAO = 12;
export const LIMITE_TEXTO_MENSAGEM = 200;

export const ehNomeFantasma = (nome) => String(nome || '').endsWith(MARCA_FANTASMA);

const idCurto = (p) => `${p}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
const listaDe = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(Boolean);
const coordenada = (v) => { if (v === '' || v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null; const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(999, Math.max(0, n)) : null; };

export function listarEfeitosMapa(il) {
    return listaDe(il && il.mapa).filter(e => e.id && TIPOS_EFEITO_MAPA.includes(e.tipo));
}
export function listarMensagensIlusao(il) {
    return listaDe(il && il.mensagens).filter(m => m.id && m.texto).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
}

// Valida um efeito do Mapa. Devolve null se faltar algo.
export function criarEfeitoMapa({ tipo, quem, nome, imitar, x, y, pct, reacao, aguenta, cena, agora = Date.now() }) {
    if (!TIPOS_EFEITO_MAPA.includes(tipo)) return null;
    const cx = coordenada(x);
    const cy = coordenada(y);
    const base = { id: idCurto('em'), tipo, cena: String(cena || 'default'), criadoEm: agora };
    if (tipo === 'esconder') return quem ? { ...base, quem: String(quem) } : null;
    // ❤️ Vida falsa: `pct` (0 a 100) da Vida máxima de `quem` que o enganado enxerga. Só a exibição; a ficha de ninguém é alterada.
    if (tipo === 'vida') {
        const p = pct === '' || pct === null || pct === undefined ? NaN : Math.round(Number(pct));
        return quem && Number.isFinite(p) ? { ...base, quem: String(quem), pct: Math.min(100, Math.max(0, p)) } : null;
    }
    if (cx === null || cy === null) return null;
    if (tipo === 'deslocar') return quem ? { ...base, quem: String(quem), x: cx, y: cy } : null;
    const rotulo = String(nome || '').trim().slice(0, 40);
    if (!rotulo) return null;
    const r = REACOES_CLONE.some(o => o.id === reacao) && reacao !== 'mestre' ? reacao : null;
    return { ...base, nome: rotulo, ...(imitar ? { imitar: String(imitar) } : {}), ...(r ? { reacao: r } : {}), ...(r === 'apanha' ? { aguenta: limparAguenta(aguenta) } : {}), x: cx, y: cy };
}

// ⚔️ Como a figura falsa reage quando o enganado rola Dano nela. 'mestre' (padrão) = o app só avisa o Mestre.
export const REACOES_CLONE = [
    { id: 'mestre', nome: 'Mestre resolve' },
    { id: 'apanha', nome: 'Parece ser atingida' },
    { id: 'esquiva', nome: 'Esquiva' },
    { id: 'atravessa', nome: 'O golpe atravessa e ela some' }
];
export const AGUENTA_PADRAO = 3;
const limparAguenta = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(10, n) : AGUENTA_PADRAO; };

// O que acontece com a figura `efeito` atingida por `atacante`. Devolve null se quem resolve é o Mestre; senão
// { efeito: figura atualizada (ou null = some), linha: o que o enganado lê, resumo: o que o Mestre lê }.
export function resolverGolpeClone(efeito, atacante, agora = Date.now()) {
    if (!efeito || efeito.tipo !== 'fantasma') return null;
    const nome = efeito.nome;
    if (efeito.reacao === 'esquiva') return { efeito, linha: `💨 ${nome} esquivou do golpe de ${atacante}!`, resumo: 'A figura esquivou.' };
    if (efeito.reacao === 'atravessa') return { efeito: null, linha: `🌫️ O golpe de ${atacante} atravessou ${nome}, que se desfez como fumaça.`, resumo: 'O golpe atravessou e a figura sumiu.' };
    if (efeito.reacao !== 'apanha') return null;
    const aguenta = limparAguenta(efeito.aguenta);
    const levados = Math.max(0, Math.round(Number(efeito.levados) || 0)) + 1;
    if (levados >= aguenta) return { efeito: null, linha: `💥 ${nome} caiu com o golpe de ${atacante} e desapareceu.`, resumo: `A figura levou ${levados} de ${aguenta} golpes e sumiu.` };
    const vidaPct = Math.round(((aguenta - levados) / aguenta) * 100);
    return { efeito: { ...efeito, aguenta, levados, vidaPct, golpeEm: agora }, linha: `🩸 Golpe de ${atacante} em ${nome}!`, resumo: `A figura levou ${levados} de ${aguenta} golpes (parece com ${vidaPct}% da Vida).` };
}

export function criarMensagemIlusao({ texto, sentido, agora = Date.now() }) {
    const t = String(texto || '').trim().slice(0, LIMITE_TEXTO_MENSAGEM);
    if (!t) return null;
    return { id: idCurto('ms'), texto: t, sentido: SENTIDOS.some(s => s.id === sentido) ? sentido : 'visao', criadoEm: agora };
}

const ESTADOS_ENGANADO = [ESTADO_OCULTA, ESTADO_DETECTADA];
// Ilusões que enganam `nome` agora (o alvo está sob efeito e o usuário mantém o Poder ligado).
export function ilusoesQueEnganam(ilusoes, nome, personagens) {
    return Object.values(normalizarMapaIlusoes(ilusoes)).filter(il => ilusaoMantida(il, (personagens || {})[il.usuario]) && (il.alvos || []).some(a => a.nome === nome && ESTADOS_ENGANADO.includes(a.estado)));
}

// Mensagens que `nome` enxerga: só as das ilusões que o enganam. Nada diz que são falsas.
export function mensagensDoAlvo(ilusoes, nome, personagens) {
    const saida = [];
    ilusoesQueEnganam(ilusoes, nome, personagens).forEach(il => listarMensagensIlusao(il).forEach(m => saida.push({ id: `${il.id}:${m.id}`, texto: m.texto, sentido: m.sentido, criadoEm: m.criadoEm || 0 })));
    return saida.sort((a, b) => a.criadoEm - b.criadoEm);
}

// O que o jogador `meuNome` vê dos personagens no Mapa da cena `cenaId`, com as ilusões aplicadas. Sem ilusão devolve o MESMO objeto.
export function aplicarVisaoEnganada(jogadores, { ilusoes, meuNome, cenaId, personagens, isMestre } = {}) {
    if (isMestre || !meuNome || !jogadores || !ilusoes) return jogadores;
    const enganam = ilusoesQueEnganam(ilusoes, meuNome, personagens);
    const cena = String(cenaId || 'default');
    const efeitos = enganam.flatMap(il => listarEfeitosMapa(il).filter(e => String(e.cena || 'default') === cena));
    if (efeitos.length === 0) return jogadores;
    const saida = { ...jogadores };
    efeitos.forEach((e) => {
        if (e.tipo === 'esconder') {
            if (e.quem !== meuNome) delete saida[e.quem];
        } else if (e.tipo === 'deslocar') {
            const f = saida[e.quem];
            if (!f || e.quem === meuNome) return;
            const atual = (f.posicoes && f.posicoes[cena]) || (f.posicao && (f.posicao.cenaId || 'default') === cena ? f.posicao : null);
            if (!atual) return; // quem não está nesta cena não aparece só por ser deslocado
            saida[e.quem] = { ...f, posicoes: { ...(f.posicoes || {}), [cena]: { ...atual, x: e.x, y: e.y, cenaId: cena } } };
        } else if (e.tipo === 'fantasma') {
            const molde = e.imitar && (jogadores[e.imitar] || (personagens || {})[e.imitar]);
            const ficha = molde ? JSON.parse(JSON.stringify(molde)) : { bio: {} };
            delete ficha.iniciativa;
            delete ficha.posicao;
            ficha.posicoes = { [cena]: { x: e.x, y: e.y, z: 0, cenaId: cena } };
            saida[`${e.nome}${MARCA_FANTASMA}`] = ficha;
        }
    });
    return saida;
}

// ==========================================
// 📜 ETAPA 3 — o feed de combate do alvo enganado
// `feedFalso` (por id): linhas que SÓ o enganado vê no feed (ex.: "Kai acertou você!"), no estilo das mensagens do sistema.
// Quem foi escondido no Mapa (`esconder`) também some das linhas do feed dele. Só a EXIBIÇÃO muda: o feed real, os turnos e o
// dano continuam como são. A Vida e as barras não são alteradas (a ficha é editável e gravaria o valor falso).
// ==========================================
export const LIMITE_FEED_FALSO = 20;
export const LIMITE_TEXTO_FEED_FALSO = 160;

export function listarFeedFalso(il) {
    return listaDe(il && il.feedFalso).filter(m => m.id && m.texto).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
}

export function criarEntradaFeedFalsa({ texto, agora = Date.now() }) {
    const t = String(texto || '').trim().slice(0, LIMITE_TEXTO_FEED_FALSO);
    return t ? { id: idCurto('ff'), texto: t, criadoEm: agora } : null;
}

// Nome como palavra inteira ("Kai" não pega "Kaito").
const escaparRegex = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const citaNome = (texto, nome) => typeof texto === 'string' && new RegExp('(?<![\\p{L}\\p{N}_])' + escaparRegex(nome) + '(?![\\p{L}\\p{N}_])', 'u').test(texto);
const entradaMencionaOculto = (d, nomes) => nomes.some(n => d && (d.nome === n || d.alvoNome === n
    || (Array.isArray(d.alvosArea) && d.alvosArea.some(a => a && a.nome === n))
    || (d.tipo === 'sistema' && citaNome(d.texto, n))));

// Feed que `meuNome` enxerga. Sem ilusão (ou Mestre) devolve o MESMO array.
export function aplicarFeedEnganado(entradas, { ilusoes, meuNome, cenaId, personagens, isMestre } = {}) {
    if (isMestre || !meuNome || !ilusoes || !Array.isArray(entradas)) return entradas;
    const enganam = ilusoesQueEnganam(ilusoes, meuNome, personagens);
    if (enganam.length === 0) return entradas;
    const cena = String(cenaId || 'default');
    const ocultos = enganam.flatMap(il => listarEfeitosMapa(il).filter(e => e.tipo === 'esconder' && String(e.cena || 'default') === cena && e.quem !== meuNome).map(e => e.quem));
    const falsas = enganam.flatMap(il => listarFeedFalso(il).map(m => ({ tipo: 'sistema', nome: 'SISTEMA', texto: m.texto, ts: m.criadoEm || 0, _chave: `ilusao-${il.id}-${m.id}` })));
    if (ocultos.length === 0 && falsas.length === 0) return entradas;
    const reais = ocultos.length > 0 ? entradas.filter(d => !entradaMencionaOculto(d, ocultos)) : entradas;
    if (falsas.length === 0) return reais;
    // As falsas entram na ordem do horário entre as reais (entradas sem horário ficam onde estão).
    const saida = [...reais];
    falsas.sort((a, b) => a.ts - b.ts).forEach((f) => {
        let pos = saida.length;
        while (pos > 0 && Number(saida[pos - 1].ts) > f.ts) pos -= 1;
        saida.splice(pos, 0, f);
    });
    return saida;
}

// ==========================================
// 🎭 ETAPA 4 — imersão: o golpe real não pode denunciar a ilusão, e o clone pode ser "atacado"
// ==========================================
// Quem foi escondido (`esconder`) do Mapa de `meuNome` por uma ilusão que o engana. Sem `cenaId`, vale para todas as cenas.
export function nomesEscondidosPara(ilusoes, meuNome, personagens, cenaId) {
    if (!ilusoes || !meuNome) return [];
    const cena = cenaId === undefined ? null : String(cenaId || 'default');
    const nomes = new Set();
    ilusoesQueEnganam(ilusoes, meuNome, personagens).forEach(il => listarEfeitosMapa(il).forEach((e) => {
        if (e.tipo === 'esconder' && e.quem && e.quem !== meuNome && (cena === null || String(e.cena || 'default') === cena)) nomes.add(e.quem);
    }));
    return [...nomes].sort();
}

// A figura falsa (id = nome + marca invisível) que engana `meuNome`: { ilusao, efeito } ou null.
export function ilusaoDoFantasma(ilusoes, meuNome, personagens, idFantasma) {
    if (!ilusoes || !meuNome || !ehNomeFantasma(idFantasma)) return null;
    for (const il of ilusoesQueEnganam(ilusoes, meuNome, personagens)) {
        const efeito = listarEfeitosMapa(il).find(e => e.tipo === 'fantasma' && `${e.nome}${MARCA_FANTASMA}` === idFantasma);
        if (efeito) return { ilusao: il, efeito };
    }
    return null;
}

// Aviso privado do Mestre quando um enganado ataca uma figura falsa. `golpes` = { acerto, dano } do que ele rolou há pouco (opcional).
export function textoGolpeNoClone({ atacante, clone, usuario, golpes, resumo, automatico }) {
    const partes = [`🌀⚔️ ${atacante} tomou como alvo (ou atacou) a figura falsa "${clone}"${usuario ? ` (ilusão de ${usuario})` : ''}.`];
    const numero = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
    if (golpes && Number.isFinite(numero(golpes.acerto))) partes.push(`Acerto: ${Math.floor(numero(golpes.acerto))}`);
    if (golpes && Number.isFinite(numero(golpes.dano))) partes.push(`Dano rolado: ${Math.floor(numero(golpes.dano))}`);
    if (resumo) partes.push(`Resolvido pelo app: ${resumo}`);
    else if (automatico) partes.push('O app resolve quando o Dano for rolado.');
    else partes.push('Resolva: o clone não se desfaz sozinho (remova-o em Mestre > Combate > Ilusões, se quiser).');
    return partes.join(' · ');
}

// ❤️ Vida falsa: a porcentagem da Vida máxima de `quem` que o enganado `meuNome` enxerga (0 a 100), ou null se nenhuma ilusão a falseia.
// `quem` é o nome do personagem (inclusive o do próprio enganado) ou o id da figura falsa. A mais recente vence.
// Uma figura falsa que já apanhou (`vidaPct`) conta como Vida falsa dela a partir da hora do golpe.
export function vidaFalsaPara(ilusoes, meuNome, personagens, quem) {
    if (!ilusoes || !meuNome || !quem) return null;
    let pct = null;
    let quando = -1;
    const considerar = (valor, em) => {
        if (valor === null || valor === '' || valor === undefined || !Number.isFinite(Number(valor))) return;
        if ((em || 0) >= quando) { pct = Number(valor); quando = em || 0; }
    };
    ilusoesQueEnganam(ilusoes, meuNome, personagens).forEach(il => listarEfeitosMapa(il).forEach((e) => {
        if (e.tipo === 'vida' && e.quem === quem) considerar(e.pct, e.criadoEm);
        else if (e.tipo === 'fantasma' && `${e.nome}${MARCA_FANTASMA}` === quem) considerar(e.vidaPct, e.golpeEm);
    }));
    return pct === null ? null : Math.min(100, Math.max(0, pct));
}

// Edição da própria Vida enquanto a tela mostra um valor falso: aplica na Vida REAL só a diferença que o jogador digitou
// (digitou "menos 10" no número falso = tira 10 do real), sem nunca gravar o número falso.
export function aplicarEdicaoSobVidaFalsa(real, mostrado, digitado, maximo) {
    const r = Number.isFinite(Number(real)) ? Number(real) : Number(maximo) || 0;
    const novo = r + ((Number(digitado) || 0) - (Number(mostrado) || 0));
    return Math.min(Number(maximo) > 0 ? Number(maximo) : novo, Math.max(0, novo));
}
