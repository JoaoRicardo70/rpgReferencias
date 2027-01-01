// ==========================================
// 🔔 AVISOS DA SEXTA-FEIRA — ela fala antes de você perguntar. Regras simples (nada de IA, então não gasta chave nem cota), comparando como
// a mesa estava com como ficou. Só leitura: nada é gravado. Quem mostra: components/mapa/AvisosSexta3D.jsx (no tabuleiro 3D) e
// components/ia/AvisosSextaBalao.jsx (um balão no botão dela, no resto do app), com hooks/useAvisosSexta.js. As falas: core/falasAvisosSexta.js.
//   Minha ficha: Vida, energia no fim, Poder que vai apagar, estado novo, buff no último turno, recarga pronta, escudo, Fadiga, sorte e azar.
//   Combate: começou, sua vez, você é o próximo.   Só o Mestre: quem da luta está quase caindo ou caiu, e quando não sobra NPC de pé.
// ==========================================
import { getTetoExibidoComFator } from './vitals.js';
import { tomDaSexta, fraseDoAviso, sorteRecente, ehCriador } from './personalidadeSexta.js';
import { calcularCustosPorTurno } from './custoPorTurno.js';
import { calcularFadigaAtual } from './fadiga.js';
import { condicoesDaFicha, nomeDoEstado, ESTADOS_NAO_NEGATIVOS } from './condicoes.js';
import { duracoesDaFicha } from './duracaoEstados.js';
import { buffsTemporariosDaFicha } from './suporte.js';
import { recargaRestanteDe } from './recargaPoder.js';
import { totalDeEscudos } from './escudos.js';
import { ehNpc } from './tipoPersonagem.js';

export const LIMIARES_VIDA = [50, 25, 10]; // % — avisa ao CRUZAR para baixo
export const LIMIAR_ENERGIA = 20; // %
export const LIMIARES_FADIGA = [70, 90]; // % — ao cruzar para cima
const SEQUENCIA_NOS_DADOS = 3;
const VIDA_DE_OUTRO = 25; // % em que o Mestre fica sabendo
const simplificar = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[?!.,;]+/g, ' ').replace(/\s+/g, ' ').trim();
const ENERGIAS = { mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };
export const DURACAO_AVISO = 6000; // ms na tela
export const DURACAO_AVISO_LONGO = 10000; // perigo e "sua vez"
export const MAX_AVISOS = 3;
export const CARENCIA_AVISOS = 3000; // ms depois de abrir sem avisar (a ficha ainda está chegando)
export const ESPERA_REPETIR = 30000; // ms: o mesmo aviso não volta antes disso (a Vida pode ficar cruzando o limite)
export const CHAVE_VOZ = 'rpgAvisosSexta_voz'; // '1' = a Sexta também fala os avisos (padrão: só mostra)
// core/configuracoes.js > avisosSexta: 'tudo', só o 'essencial' ou 'nada'.
const ESSENCIAIS = new Set(['combate', 'vida', 'vez', 'vaiDesligar', 'escudo', 'outroZero', 'todosCairam']);

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

// Sem valor (ou com lixo no lugar) a barra está cheia, como no resto do app: nunca vira "Vida zerada".
const vitalAtual = (v, teto) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? teto : Number(v));
// Vida da ficha: { atual, pct (0–100) }, ou null se a ficha não tem Vida.
export function vidaDaFicha(ficha) {
    if (!ficha || !ficha.vida) return null;
    let teto = 0;
    try { teto = num(getTetoExibidoComFator('vida', ficha)); } catch (e) { teto = 0; }
    if (teto <= 0) return null;
    const atual = vitalAtual(ficha.vida.atual, teto);
    return { atual, pct: Math.max(0, Math.min(100, (atual / teto) * 100)) };
}
export function porcentagemDeVida(ficha) {
    const v = vidaDaFicha(ficha);
    return v ? v.pct : null;
}

// Como a mesa está agora, do ponto de vista de quem joga.
export function fotoParaAvisos({ minhaFicha, meuNome, resumoTurno } = {}) {
    const ordem = Array.isArray(resumoTurno && resumoTurno.ordem) ? resumoTurno.ordem.filter(Boolean) : [];
    const emCombate = ordem.length > 0 && !!(resumoTurno && resumoTurno.combateAtivo);
    let vezDe = null; let proximo = null;
    if (emCombate) {
        const idx = ((Math.floor(num(resumoTurno.turnoAtualIndex)) % ordem.length) + ordem.length) % ordem.length;
        vezDe = ordem[idx] && ordem[idx].nome;
        proximo = ordem.length > 1 ? (ordem[(idx + 1) % ordem.length] && ordem[(idx + 1) % ordem.length].nome) : null;
    }
    return {
        meuNome: meuNome || '',
        vida: vidaDaFicha(minhaFicha),
        emCombate,
        vezDe,
        proximo,
        cena: (resumoTurno && resumoTurno.cenaId) || '',
        rodada: emCombate ? num(resumoTurno.rodadaAtual) : 0,
        turno: emCombate ? `${num(resumoTurno.rodadaAtual)}#${num(resumoTurno.turnoAtualIndex)}#${ordem.map(e => e.nome).join('|')}` : '',
    };
}

const tentar = (fn, padrao) => { try { return fn(); } catch (e) { return padrao; } };
// A foto inteira (fotoCompleta): o que fotoParaAvisos já traz, mais o resto da MINHA ficha e, só para o Mestre, a Vida de quem está na luta.
// As contas de máximo são caras numa ficha grande: a parte da ficha é refeita só quando a ficha muda, e a Vida de outro só quando ela muda
// (`antes`: a foto anterior).
const SEM_FICHA = {};
const daFicha = new WeakMap();
function parteDaFicha(f) {
    if (!daFicha.has(f)) daFicha.set(f, calcularParteDaFicha(f));
    return daFicha.get(f);
}
function calcularParteDaFicha(f) {
    const energias = {};
    Object.keys(ENERGIAS).forEach((k) => {
        const teto = tentar(() => num(getTetoExibidoComFator(k, f)), 0);
        if (f[k] && teto > 0) { const atual = vitalAtual(f[k].atual, teto); energias[k] = { atual, pct: Math.max(0, Math.min(100, (atual / teto) * 100)) }; }
    });
    const prazos = tentar(() => duracoesDaFicha(f), {});
    const condicoes = tentar(() => condicoesDaFicha(f), []);
    const acabando = {};
    condicoes.filter(c => ESTADOS_NAO_NEGATIVOS.includes(c.id) && prazos[c.id]).forEach((c) => { acabando[`e:${c.id}`] = { nome: nomeDoEstado(c.id), restam: prazos[c.id] }; });
    tentar(() => buffsTemporariosDaFicha(f), []).filter(b => b.nome && b.restantes > 0).forEach((b) => { acabando[`b:${b.nome}`] = { nome: b.nome, restam: b.restantes }; });
    const recargas = {};
    (Array.isArray(f.poderes) ? f.poderes : []).filter(p => p && p.nome).forEach((p) => { recargas[p.id] = { nome: p.nome, restam: recargaRestanteDe(p), ligavel: p.uso !== 'direto' && !p.ativa }; });
    return {
        energias, acabando, recargas,
        vaiDesligar: tentar(() => calcularCustosPorTurno(f).desligar, []).map(d => ({ id: d.id, nome: d.nome, energia: ENERGIAS[d.energia] || d.energia })),
        estados: condicoes.filter(c => !ESTADOS_NAO_NEGATIVOS.includes(c.id)).map(c => c.id),
        escudo: tentar(() => totalDeEscudos(f), 0),
        fadiga: tentar(() => num(calcularFadigaAtual(f)), 0),
        vida: vidaDaFicha(f),
    };
}
export function fotoCompleta({ minhaFicha, meuNome, resumoTurno, personagens = null, feed = null, isMestre = false, antes = null } = {}) {
    const base = fotoParaAvisos({ meuNome, resumoTurno });
    const sorte = sorteRecente(feed, meuNome);
    const grupo = {};
    if (isMestre && base.emCombate && personagens) {
        [...new Set(resumoTurno.ordem.filter(Boolean).map(e => e.nome))].filter(n => n && n !== meuNome).forEach((n) => {
            const ficha = personagens[n];
            const velha = antes && antes.grupo && antes.grupo[n];
            if (velha && ficha && ficha.vida && num(ficha.vida.atual) === velha.atual) { grupo[n] = velha; return; }
            const v = vidaDaFicha(ficha);
            if (v) grupo[n] = { pct: v.pct, atual: v.atual, npc: ehNpc(personagens[n]) };
        });
    }
    return {
        ...base, ...parteDaFicha(minhaFicha || SEM_FICHA), completa: true, grupo,
        erros: sorte.errosSeguidos, acertos: sorte.acertosSeguidos,
    };
}

const juntar = (nomes) => (nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0] || '');
const poucos = (nomes) => (nomes.length > 3 ? `${nomes.slice(0, 3).join(', ')} e mais ${nomes.length - 3}` : juntar(nomes));

// O que importa na hora de jogar, numa linha. Com o criador e o Mestre ela conta tudo; do resto da mesa, só o mais urgente.
export function resumoDaVez(foto, tom) {
    if (!foto || !foto.completa) return '';
    const fracas = Object.entries(foto.energias).filter(([, e]) => e.pct <= LIMIAR_ENERGIA).map(([k, e]) => `${ENERGIAS[k]} ${Math.round(e.pct)}%`);
    const itens = [
        foto.vida && foto.vida.pct <= 50 ? `❤️ Vida ${Math.round(foto.vida.pct)}%` : '',
        foto.vaiDesligar.length ? `🕯️ apaga no próximo turno: ${poucos(foto.vaiDesligar.map(d => d.nome))}` : '',
        foto.estados.length ? `☣️ ${poucos(foto.estados.map(nomeDoEstado))}` : '',
        fracas.length ? `🔋 ${fracas.join(', ')}` : '',
        foto.fadiga >= LIMIARES_FADIGA[0] ? `😮‍💨 Fadiga ${Math.round(foto.fadiga)}%` : '',
    ].filter(Boolean);
    return (tom === 'jogador' ? itens.slice(0, 1) : itens).join(' · ');
}

// Avisos que surgem da mudança `antes` → `agora`. Na primeira foto (antes = null) não avisa nada: quem abre o
// tabuleiro no meio do combate não leva uma enxurrada de avisos velhos.
// As falas seguem o tom da Sexta (core/personalidadeSexta.js): doce com o criador, parceira do Mestre, ácida com os outros, fria em perigo.
// `opcoes.sorteio()` → [0, 1) escolhe a variação de cada fala; `opcoes.momento` entra no id (os testes passam fixos); `persona`: 'sexta' |
// 'bb'; `recentes`: últimas falas (não se repete). Cada aviso: { id, tipo, chave, nivel, tom, texto, detalhe?, pergunta? } — `pergunta` é o
// que o botão do aviso manda para a conversa.
export function avisosNovos(antes, agora, { momento = Date.now(), sorteio = Math.random, isMestre = false, persona = 'sexta', recentes = [] } = {}) {
    if (!antes || !agora || antes.meuNome !== agora.meuNome) return [];
    const avisos = [];
    const ditas = [...recentes];
    const meuTom = tomDaSexta({ meuNome: agora.meuNome, vidaPct: agora.vida ? agora.vida.pct : null, isMestre });
    const aviso = (tipo, nivel = 'info', { pct = null, dados = {}, tom = meuTom, pergunta = '', detalhe = '', chave = '' } = {}) => {
        const texto = fraseDoAviso(tipo, tom, { pct, dados, persona, recentes: ditas, sorteio: sorteio() });
        ditas.push(texto);
        avisos.push({ id: `${tipo}_${momento}_${avisos.length}`, tipo, chave: `${tipo}|${chave || dados.nome || ''}`, nivel, tom, texto, ...(detalhe ? { detalhe } : {}), ...(pergunta ? { pergunta } : {}) });
    };

    // O Mestre foi olhar outra cena e voltou: o combate de lá não começou agora.
    const mesmaCena = antes.cena === agora.cena;
    if (!antes.emCombate && agora.emCombate && mesmaCena) aviso('combate');

    // Só quando a Vida de fato CAIU (um teto maior por Forma/buff baixa a % sem dano nenhum e não avisa).
    if (antes.vida && agora.vida && agora.vida.atual < antes.vida.atual) {
        const cruzados = LIMIARES_VIDA.filter(l => antes.vida.pct > l && agora.vida.pct <= l);
        // A zero é outro aviso, mesmo que já estivesse abaixo de 10%.
        const zerou = Math.round(agora.vida.pct) <= 0 && Math.round(antes.vida.pct) > 0;
        if (cruzados.length || zerou) {
            const pior = zerou ? 0 : Math.min(...cruzados);
            aviso('vida', pior <= 25 ? 'perigo' : 'atencao', { pct: agora.vida.pct, chave: String(pior), ...(pior <= 25 ? { pergunta: 'Como estou?' } : {}) });
        }
    }

    // Conta quem é a vez e a rodada, não a ordem: alguém entrar ou sair da iniciativa no meio do meu turno não é "sua vez" de novo.
    const passou = (quem) => agora[quem] === agora.meuNome && (antes[quem] !== agora.meuNome || antes.rodada !== agora.rodada);
    const daVez = `${agora.cena}#${agora.rodada}`;
    if (agora.emCombate && agora.meuNome && (mesmaCena || !isMestre)) {
        if (passou('vezDe')) aviso('vez', 'destaque', { detalhe: resumoDaVez(agora, meuTom), chave: daVez, ...(agora.completa ? { pergunta: 'Quem está perto de mim?' } : {}) });
        else if (agora.vezDe !== agora.meuNome && passou('proximo')) aviso('proximo', 'info', { chave: daVez });
    }
    if (antes.completa && agora.completa) avisosDaFicha(antes, agora, aviso, { isMestre });
    return avisos;
}

function avisosDaFicha(antes, agora, aviso, { isMestre }) {
    const luta = agora.emCombate;
    if (antes.escudo > 0 && agora.escudo <= 0 && luta) aviso('escudo', 'atencao');

    const antigos = new Set(antes.vaiDesligar.map(d => String(d.id)));
    const apagam = luta ? agora.vaiDesligar.filter(d => !antigos.has(String(d.id))) : [];
    if (apagam.length) {
        aviso('vaiDesligar', 'atencao', {
            dados: { nome: poucos(apagam.map(d => d.nome)), energia: juntar([...new Set(apagam.map(d => d.energia))]) },
            ...(apagam.length === 1 ? { pergunta: `Desliga ${apagam[0].nome}` } : {}),
        });
    }

    const novos = agora.estados.filter(id => !antes.estados.includes(id));
    if (novos.length) aviso('estado', 'atencao', { dados: { nome: poucos(novos.map(nomeDoEstado)) }, pergunta: novos.length === 1 ? `O que é ${nomeDoEstado(novos[0])}?` : 'Quais meus estados?' });
    else if (antes.estados.length && !agora.estados.length && luta) aviso('livre');

    const fracas = Object.keys(agora.energias).filter(k => antes.energias[k] && agora.energias[k].atual < antes.energias[k].atual && antes.energias[k].pct > LIMIAR_ENERGIA && agora.energias[k].pct <= LIMIAR_ENERGIA);
    if (fracas.length) aviso('energia', 'atencao', { pct: Math.min(...fracas.map(k => agora.energias[k].pct)), dados: { nome: juntar(fracas.map(k => ENERGIAS[k])) } });

    const fim = Object.keys(agora.acabando).filter(k => agora.acabando[k].restam === 1 && !(antes.acabando[k] && antes.acabando[k].restam === 1) && antes.acabando[k]);
    if (fim.length && luta) aviso('acabando', 'info', { dados: { nome: poucos(fim.map(k => agora.acabando[k].nome)) } });

    const prontas = Object.keys(agora.recargas).filter(id => agora.recargas[id].restam <= 0 && antes.recargas[id] && antes.recargas[id].restam > 0).map(id => agora.recargas[id]);
    if (prontas.length && luta) aviso('pronta', 'info', { dados: { nome: poucos(prontas.map(p => p.nome)) }, ...(prontas.length === 1 && prontas[0].ligavel ? { pergunta: `Liga ${prontas[0].nome}` } : {}) });

    const cansou = LIMIARES_FADIGA.filter(l => antes.fadiga < l && agora.fadiga >= l);
    if (cansou.length) aviso('fadiga', 'atencao', { pct: agora.fadiga, chave: String(Math.max(...cansou)) });

    if (antes.vida && agora.vida && antes.vida.pct > 0 && antes.vida.pct <= 25 && agora.vida.pct >= 50 && agora.vida.atual > antes.vida.atual) aviso('recuperou', 'info', { pct: agora.vida.pct });

    // Só na hora em que a sequência cresce, e a cada 3: 3, 6, 9...
    if (luta && agora.erros > antes.erros && agora.erros % SEQUENCIA_NOS_DADOS === 0) aviso('azar', 'info', { dados: { n: agora.erros }, chave: String(agora.erros) });
    if (luta && agora.acertos > antes.acertos && agora.acertos % SEQUENCIA_NOS_DADOS === 0) aviso('sorte', 'info', { dados: { n: agora.acertos }, chave: String(agora.acertos) });

    if (!isMestre) return;
    const tom = ehCriador(agora.meuNome) ? 'criador' : 'mestre'; // a minha Vida baixa não muda como ela fala da mesa
    const comuns = Object.keys(agora.grupo).filter(n => antes.grupo[n] && agora.grupo[n].atual < antes.grupo[n].atual);
    const zerados = comuns.filter(n => agora.grupo[n].atual <= 0 && antes.grupo[n].atual > 0);
    const quase = comuns.filter(n => agora.grupo[n].atual > 0 && agora.grupo[n].pct <= VIDA_DE_OUTRO && antes.grupo[n].pct > VIDA_DE_OUTRO);
    const npcs = Object.values(agora.grupo).filter(g => g.npc);
    const acabou = npcs.length > 0 && npcs.every(g => g.atual <= 0) && zerados.some(n => agora.grupo[n].npc);
    const caidos = acabou ? zerados.filter(n => !agora.grupo[n].npc) : zerados;
    if (caidos.length) aviso('outroZero', 'atencao', { tom, dados: { nome: poucos(caidos) } });
    if (quase.length) aviso('outroVida', 'info', { tom, pct: Math.max(1, Math.min(...quase.map(n => agora.grupo[n].pct))), dados: { nome: poucos(quase) }, ...(quase.length === 1 ? { pergunta: `Como está ${quase[0]}?` } : {}) });
    if (acabou) aviso('todosCairam', 'destaque', { tom, pergunta: 'Encerra o combate' });
}

const PESO = { perigo: 3, destaque: 2, atencao: 1, info: 0 };
// Junta com os que ainda estão na tela: passando de MAX_AVISOS, sai primeiro o menos importante (entre iguais, o mais velho).
export function juntarAvisos(naTela, novos) {
    const todos = [...naTela, ...novos];
    const sobra = todos.length - MAX_AVISOS;
    if (sobra <= 0) return todos;
    const saem = new Set([...todos].sort((a, b) => PESO[a.nivel] - PESO[b.nivel]).slice(0, sobra));
    return todos.filter(a => !saem.has(a));
}
// "Sua vez" e "você é o próximo" saem da tela assim que deixam de ser verdade.
export const avisoVencido = (a, foto) => (a.tipo === 'vez' && !(foto.emCombate && foto.vezDe === foto.meuNome)) || (a.tipo === 'proximo' && !(foto.emCombate && foto.proximo === foto.meuNome));
// O que vai mesmo para a tela: o que a pessoa quer receber, sem repetir o mesmo aviso em seguida e sem passar de MAX_AVISOS (ficam os mais
// importantes, na ordem em que surgiram). `vistos` (Map chave → quando) é atualizado aqui.
export function escolherAvisos(avisos, { nivel = 'tudo', vistos = new Map(), momento = Date.now() } = {}) {
    if (nivel === 'nada') return [];
    const bons = avisos.filter(a => (nivel !== 'essencial' || ESSENCIAIS.has(a.tipo)) && !(momento - (vistos.get(a.chave) ?? -Infinity) < ESPERA_REPETIR));
    const fora = new Set([...bons].sort((a, b) => PESO[b.nivel] - PESO[a.nivel]).slice(MAX_AVISOS));
    const ficam = bons.filter(a => !fora.has(a));
    vistos.forEach((quando, chave) => { if (momento - quando >= ESPERA_REPETIR) vistos.delete(chave); });
    ficam.forEach(a => vistos.set(a.chave, momento));
    return ficam;
}

// 💬 "para de me avisar", "só avisa o importante", "volta a avisar", "fala os avisos" → { nivel } | { voz } | null
export function pedidoDeAvisos(texto) {
    const t = simplificar(texto).replace(/^(?:(?:ei|hey|oi|ok) )?(?:sexta(?:[ -]?feira)?|bb(?:[ -]?chan)?)[ :]+/, '').replace(/ por favor$/, '');
    // "não precisa avisar" sozinho é resposta de conversa (sobre um recado): só vale com "mais", "nada" ou "os avisos".
    if (/^(?:para|pare|parar) de (?:me )?avisar(?: (?:de )?tudo)?$|^nao (?:precisa |quero que voce )?(?:mais )?(?:me )?avis(?:a|e|ar|es) (?:de )?(?:mais(?: nada)?|nada)$|^nao precisa mais me avisar$|^(?:desliga|desligue|desativa|desative|silencia|para|tira) (?:com )?(?:os )?(?:seus |teus )?avisos$|^sem avisos$/.test(t)) return { nivel: 'nada' };
    if (/^(?:so |somente |apenas )(?:me )?avis[ae] (?:o |do )?(?:importante|essencial|urgente)$|^(?:me )?avis[ae] (?:so|somente|apenas) (?:o |do )?(?:importante|essencial|urgente)$|^(?:so |apenas )?(?:os )?avisos (?:importantes|essenciais)$/.test(t)) return { nivel: 'essencial' };
    if (/^(?:volta|volte|pode voltar) a (?:me )?avisar(?: (?:de )?tudo)?$|^(?:pode )?(?:me )?avis(?:a|e|ar)(?: de)? tudo$|^(?:liga|ligue|ativa|ative) (?:os )?(?:seus |teus )?avisos$/.test(t)) return { nivel: 'tudo' };
    if (/^(?:nao fal[ae]|para de falar|pare de falar|cala|desliga a voz d)(?: |)(?:os |nos )avisos(?: em voz alta)?$|^avisos sem voz$/.test(t)) return { voz: false };
    if (/^(?:fala|fale|falar|le|leia|narra) (?:os )?avisos(?: em voz alta)?$|^(?:liga|ative|ativa) a voz (?:dos|nos) avisos$|^avisos (?:com voz|falados|em voz alta)$/.test(t)) return { voz: true };
    return null;
}

// Texto para a voz: sem emoji.
export function textoFaladoDoAviso(texto) {
    return String(texto || '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').trim();
}

const ouvintesVoz = new Set();
export const assinarAvisosFalados = (fn) => { ouvintesVoz.add(fn); return () => ouvintesVoz.delete(fn); };
export function avisosFalados() {
    try { return localStorage.getItem(CHAVE_VOZ) === '1'; } catch (e) { return false; }
}
export function definirAvisosFalados(ligado) {
    try { localStorage.setItem(CHAVE_VOZ, ligado ? '1' : '0'); } catch (e) { /* sem localStorage */ }
    ouvintesVoz.forEach(fn => fn());
}
