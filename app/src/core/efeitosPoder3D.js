// ==========================================
// ✨ EFEITOS DE PODER NO 3D (item 7): o que o feed de combate vira no tabuleiro 3D.
// Cada ACERTO manda um projétil (ou um corte, corpo a corpo) do atacante até cada alvo: faísca em quem foi acertado,
// "Errou" em quem escapou. Cada DANO repete o golpe na cor do elemento, com explosão, faíscas, onda no chão e o número
// subindo; crítico e fatal são maiores (dourado / vermelho). Dano em área ganha uma onda no chão do tamanho da área.
// Lógica pura: o desenho fica em components/mapa/EfeitosPoder3D.jsx. Só visual: nada aqui muda regra.
// ==========================================
import { ELEMENTOS_SISTEMA, chaveElemento } from './elementos';
import { normalizarTipoGolpe, TIPO_GOLPE_PROJETIL, TIPO_GOLPE_CORPO } from './tipoGolpe';

export const COR_NEUTRA = '#00ffcc'; // acerto (ainda sem elemento) e elemento desconhecido
export const COR_CINETICO = '#f2f2f2'; // golpe físico: branco (o cinza da lista some no chão)
export const COR_CRITICO = '#ffcc00';
export const COR_FATAL = '#ff003c';
export const COR_ERROU = '#9aa4b2';

export const IDADE_MAXIMA_DO_EVENTO_MS = 10000; // feed carregado agora (entrar na mesa, reconectar) não é animado de novo
export const NOVOS_POR_VEZ = 4; // no máximo isto de entradas novas de uma vez vira efeito (as mais recentes)
export const LIMITE_DE_EFEITOS = 10; // efeitos ao mesmo tempo na tela (o mais antigo sai primeiro)

export const SEGUNDOS_POR_CASA = 0.05;
export const VOO_MINIMO = 0.22;
export const VOO_MAXIMO = 0.8;
export const DURACAO_DO_CORTE = 0.28; // corpo a corpo: o tempo do corte antes do impacto
export const DURACAO_DO_IMPACTO = 0.9;
export const DURACAO_DO_NUMERO = 1.6;
export const ALCANCE_CORPO_A_CORPO = 1.6; // casas: até aqui, sem tipo declarado, o golpe é corte
export const ALTURA_DO_PEITO = 0.7; // casas acima dos pés do standee (o centro da placa)
export const ARCO_POR_CASA = 0.04;
export const ARCO_MAXIMO = 0.8;
export const DESVIO_DO_ERRO = 0.9; // casas para o lado que o projétil passa de quem esquivou
export const PASSA_DO_ALVO = 1.4; // casas além do alvo que o projétil errado ainda voa

const NIVEIS = ['normal', 'critico', 'fatal'];
const ESCALA_DO_NIVEL = { normal: 1, critico: 1.45, fatal: 2 };
const FAISCAS_DO_NIVEL = { normal: 10, critico: 16, fatal: 24 };

const texto = (v) => (v === null || v === undefined ? '' : String(v));
const finito = (v) => Number.isFinite(Number(v)) && v !== null && v !== '' && typeof v !== 'boolean';

// Cor do golpe pelo elemento (lista do sistema: core/elementos.js). Sem elemento: neutra; Cinético: branco.
export function corDoElemento(elemento) {
    const chave = chaveElemento(texto(elemento));
    if (!chave) return COR_NEUTRA;
    if (chave === 'fisico' || chave === 'cinetico') return COR_CINETICO;
    const e = ELEMENTOS_SISTEMA.find(el => el.id === chave);
    return e && typeof e.cor === 'string' ? e.cor : COR_NEUTRA;
}

export function nivelDoGolpe(entrada) {
    const n = texto(entrada && entrada.golpeNivel);
    if (NIVEIS.includes(n)) return n;
    return entrada && entrada.golpeCritico ? 'critico' : 'normal';
}

export const escalaDoNivel = (nivel) => ESCALA_DO_NIVEL[nivel] || 1;
export const faiscasDoNivel = (nivel) => FAISCAS_DO_NIVEL[nivel] || FAISCAS_DO_NIVEL.normal;

// Nome do personagem a partir do id do alvo ('pj:<nome>') ou do nome.
function nomeDoAlvo(item) {
    if (!item) return '';
    if (typeof item === 'string') return item.replace(/^pj:/, '');
    const id = texto(item.alvoId);
    if (id.startsWith('pj:')) return id.slice(3);
    return texto(item.personagemNome || item.nome);
}

// Quem o golpe tocou: { nome, acertou }. Acerto: alvosArea (cada um com acertou). Dano: os alvos em área que levaram
// dano (alvosAplicados) ou o alvo único (alvoNome). Repetidos e vazios saem.
export function alvosDaEntrada(entrada) {
    if (!entrada || typeof entrada !== 'object') return [];
    let lista = [];
    if (entrada.tipo === 'acerto') {
        lista = (Array.isArray(entrada.alvosArea) ? entrada.alvosArea : []).map(a => ({ nome: nomeDoAlvo(a), acertou: !!(a && a.acertou) }));
    } else if (entrada.tipo === 'dano') {
        if (Array.isArray(entrada.alvosAplicados) && entrada.alvosAplicados.length > 0) lista = entrada.alvosAplicados.map(n => ({ nome: nomeDoAlvo(n), acertou: true }));
        else if (entrada.alvoNome) lista = [{ nome: nomeDoAlvo(entrada.alvoNome), acertou: true }];
    }
    const vistos = new Set();
    return lista.filter(a => {
        if (!a.nome || vistos.has(a.nome)) return false;
        vistos.add(a.nome);
        return true;
    });
}

// O número que sobe no alvo: o MESMO que o feed mostra para quem olha (FeedCombate.jsx). O jogador vê o dano do golpe;
// o Mestre, com alvo único, o dano aplicado de fato. Sem número válido: null.
export function numeroDoDano(entrada, { isMestre = false } = {}) {
    if (!entrada || entrada.tipo !== 'dano') return null;
    const valor = isMestre && entrada.alvoNome && finito(entrada.danoAplicado) ? Number(entrada.danoAplicado) : Number(entrada.dano);
    if (!Number.isFinite(valor) || valor < 0) return null;
    return Math.floor(valor).toLocaleString('pt-BR');
}

// Uma entrada do feed vira um efeito, ou null (não é golpe, sem alvo, sem atacante).
export function efeitoDaEntrada(entrada, { isMestre = false } = {}) {
    if (!entrada || (entrada.tipo !== 'acerto' && entrada.tipo !== 'dano') || entrada.golpeCancelado) return null; // cancelado por um contra-ataque: não chegou a sair
    const atacante = texto(entrada.nome);
    const alvos = alvosDaEntrada(entrada).filter(a => a.nome !== atacante);
    if (!atacante || alvos.length === 0) return null;
    const ehDano = entrada.tipo === 'dano';
    const nivel = ehDano ? nivelDoGolpe(entrada) : 'normal';
    const area = Math.max(0, Number(entrada.areaEf) || 0);
    return {
        id: entrada._chave ? `${entrada.tipo}|${entrada._chave}` : `${entrada.tipo}|${texto(entrada.ts)}|${atacante}`,
        tipo: entrada.tipo,
        atacante,
        alvos,
        cor: ehDano ? corDoElemento(entrada.elemento) : COR_NEUTRA,
        nivel,
        forma: ehDano ? normalizarTipoGolpe(entrada.tipoGolpe) : '',
        numero: ehDano ? numeroDoDano(entrada, { isMestre }) : null,
        morreu: ehDano && !!entrada.alvoNome && entrada.alvoSobreviveu === false,
        area: ehDano && alvos.length > 1 ? Math.max(area, 1) : area,
    };
}

// As entradas que chegaram desde a última olhada (o feed é podado no store: conta = tamanho + descartados), recentes
// (ts até IDADE_MAXIMA atrás; sem ts não anima) e no máximo NOVOS_POR_VEZ.
export function entradasNovas(feed, totalAntes, totalAgora, agora = Date.now()) {
    const lista = Array.isArray(feed) ? feed : [];
    const novas = Math.max(0, (Number(totalAgora) || 0) - (Number(totalAntes) || 0));
    if (novas === 0 || lista.length === 0) return [];
    return lista.slice(-Math.min(novas, lista.length))
        .filter(e => e && finito(e.ts) && agora - Number(e.ts) <= IDADE_MAXIMA_DO_EVENTO_MS && Number(e.ts) - agora <= IDADE_MAXIMA_DO_EVENTO_MS)
        .slice(-NOVOS_POR_VEZ);
}

// Acrescenta efeitos novos sem repetir id, mantendo só os LIMITE_DE_EFEITOS mais recentes.
export function juntarEfeitos(atuais, novos) {
    const lista = Array.isArray(atuais) ? [...atuais] : [];
    (Array.isArray(novos) ? novos : []).forEach(e => {
        if (e && e.id && !lista.some(x => x.id === e.id)) lista.push(e);
    });
    return lista.slice(-LIMITE_DE_EFEITOS);
}

const distancia = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]);

// Projétil ou corte: o tipo declarado no golpe vale; sem ele, perto é corte e longe é projétil.
export function formaDoTrajeto(forma, de, para) {
    const f = normalizarTipoGolpe(forma);
    if (f === TIPO_GOLPE_PROJETIL) return TIPO_GOLPE_PROJETIL;
    if (f === TIPO_GOLPE_CORPO) return TIPO_GOLPE_CORPO;
    if (!de || !para) return TIPO_GOLPE_CORPO;
    return distancia(de, para) > ALCANCE_CORPO_A_CORPO ? TIPO_GOLPE_PROJETIL : TIPO_GOLPE_CORPO;
}

// Quanto o golpe leva até chegar (segundos): o projétil voa pela distância; o corte tem tempo fixo; sem atacante, nada.
export function duracaoDaChegada(forma, de, para) {
    if (!de || !para) return 0;
    if (forma !== TIPO_GOLPE_PROJETIL) return DURACAO_DO_CORTE;
    return Math.min(VOO_MAXIMO, Math.max(VOO_MINIMO, distancia(de, para) * SEGUNDOS_POR_CASA));
}

// Ponto no peito de quem está em `pes` ([x, y, z] dos pés, do registro de posições do Tabuleiro3D).
export const peitoDe = (pes) => (pes ? [pes[0], pes[1] + ALTURA_DO_PEITO, pes[2]] : null);

// Para onde vai o projétil que errou: passa ao lado do alvo (lado fixo por nome, sem sortear a cada quadro) e segue.
export function destinoDoErro(de, para, nome = '') {
    if (!de || !para) return para || null;
    const dx = para[0] - de[0];
    const dz = para[2] - de[2];
    const d = Math.hypot(dx, dz) || 1;
    const ux = dx / d; const uz = dz / d;
    let soma = 0;
    for (let i = 0; i < nome.length; i++) soma += nome.charCodeAt(i);
    const lado = soma % 2 === 0 ? 1 : -1;
    return [para[0] + ux * PASSA_DO_ALVO - uz * DESVIO_DO_ERRO * lado, para[1], para[2] + uz * PASSA_DO_ALVO + ux * DESVIO_DO_ERRO * lado];
}

// Ponto do voo em t (0..1), num arco baixo (sobe mais quanto mais longe, até ARCO_MAXIMO).
export function pontoNoVoo(de, para, t) {
    const k = Math.min(1, Math.max(0, Number(t) || 0));
    const arco = Math.min(ARCO_MAXIMO, distancia(de, para) * ARCO_POR_CASA) * Math.sin(Math.PI * k);
    return [de[0] + (para[0] - de[0]) * k, de[1] + (para[1] - de[1]) * k + arco, de[2] + (para[2] - de[2]) * k];
}

// Explosão do impacto em `t` segundos depois da chegada: cresce rápido e some.
export function explosaoDoImpacto(t, nivel = 'normal') {
    if (!(t >= 0) || t > DURACAO_DO_IMPACTO) return { visivel: false, raio: 0, opacidade: 0 };
    const k = t / DURACAO_DO_IMPACTO;
    const escala = escalaDoNivel(nivel);
    return { visivel: true, raio: (0.25 + (1 - Math.pow(1 - k, 3)) * 0.9) * escala, opacidade: Math.pow(1 - k, 1.6) };
}

// Valor de 0 a 1 que não muda de um quadro para o outro (posições das faíscas).
export function acaso(semente, i, canal = 0) {
    const v = Math.sin((semente + 1) * 12.9898 + i * 78.233 + canal * 37.719) * 43758.5453;
    return v - Math.floor(v);
}

export function sementeDoTexto(s) {
    let h = 0;
    const t = texto(s);
    for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 100000;
    return h;
}

// Faíscas do impacto: direções saindo do peito (mais para cima que para baixo) e velocidades.
export function faiscasDoImpacto(semente, quantidade) {
    const n = Math.max(0, Math.floor(Number(quantidade) || 0));
    const lista = [];
    for (let i = 0; i < n; i++) {
        const ang = acaso(semente, i, 0) * Math.PI * 2;
        const subida = 0.2 + acaso(semente, i, 1) * 0.9;
        const vel = 2.2 + acaso(semente, i, 2) * 2.6;
        lista.push({ dx: Math.cos(ang), dy: subida, dz: Math.sin(ang), vel, tamanho: 0.04 + acaso(semente, i, 3) * 0.05 });
    }
    return lista;
}

// Onde a faísca está `t` segundos depois do impacto (cai com a gravidade, freando no ar).
export function posicaoDaFaisca(f, t, escala = 1) {
    const s = Math.max(0, t);
    const ida = (1 - Math.exp(-3 * s)) / 3 * f.vel * escala;
    return [f.dx * ida, f.dy * ida - 2.5 * s * s, f.dz * ida];
}

// Opacidade de algo que vive `duracao` segundos e some no último terço.
export function opacidadeAoSumir(t, duracao) {
    if (!(t >= 0) || t >= duracao) return 0;
    const fim = duracao * (2 / 3);
    return t <= fim ? 1 : 1 - (t - fim) / (duracao - fim);
}

// Quanto o efeito inteiro dura (o último impacto + o número subindo), para tirá-lo da tela depois.
export function duracaoTotal(efeito) {
    const base = (efeito && efeito.tipo === 'dano') ? Math.max(DURACAO_DO_IMPACTO, DURACAO_DO_NUMERO) : DURACAO_DO_IMPACTO + 0.4;
    return VOO_MAXIMO + base + 0.2;
}
