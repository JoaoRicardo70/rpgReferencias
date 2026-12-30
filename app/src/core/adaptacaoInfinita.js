// ==========================================
// ♾️ REGRAS DA ADAPTAÇÃO INFINITA — lógica pura. São regras extras do capítulo Marcadores & Adaptação (página IV), que só o
// Mestre/Co-Mestre liga, uma a uma, na ficha de quem tem uma Adaptação desse tipo (ex.: o Infinity "Adaptação Infinita" do Natsu).
// Tudo vale só NA LUTA e zera quando ela acaba (como a Adaptação por tipo de ataque, core/adaptacaoTipo.js).
//
//   resistencia  Resistência e imunidade a dano: cada golpe recebido conta para o elemento dele. Ao chegar ao número de golpes da
//                categoria (TABELA_ADAPTACAO_INFINITA) fica Resistente (50%); ao chegar ao segundo número, Imune (100%).
//                Condições também contam: cada vez que uma é aplicada, +1; com 5 tem vantagem para resistir a ela, com 6 é imune.
//   acerto       +8 de Acerto no começo de cada turno seu (acumula na cena).
//   ca           +8 de Resistência (CA) no começo de cada turno seu, se você tomou algum golpe desde o turno anterior.
//   queda        Ao cair a 0 de Vida: imune a tudo que os inimigos já usaram na luta (elementos e condições).
//   continuo     Dano contínuo (Queimado, Sangrando, Envenenado...) só dura 2 turnos seus: depois sai e você fica imune a ele.
//   analise      Analisar a luta: gasta Ações, uma a uma, até chegar à dificuldade; aí o Mestre revela o melhor meio de vencer.
//
// Onde fica cada coisa (três nós separados, cada um gravado por um só lugar, para uma gravação não apagar a outra):
//   ficha.combate.adaptacaoRegras  = { resistencia: true, ... }                              (o Mestre, no capítulo)
//   ficha.combate.adaptacaoTipos   = { ..., niveis: { 'basicos:fogo': 3 }, total, estados: { queimado: 2 }, fotoEstados, imunes, caido }
//                                    (o app do dono, que lê o Feed: hooks/useAdaptacaoPorTipo.js)
//   ficha.combate.adaptacaoInfinita = { turnos, atingido, vistos, dot: { queimado: 1 }, imuneDot: { queimado: true } }
//                                    (o começo do turno: core/adaptacaoInfinitaTurno.js)
//   ficha.combate.adaptacaoAnalise  = { dificuldade, gastas }                                (o dono, no capítulo)
// Este módulo não importa core/efeitosCondicionais.js (ele importa este).
// ==========================================
import { getNivelLimiteDados } from './limiteDados.js';
import { chaveElemento, ELEMENTOS_SISTEMA } from './elementos.js';

export const REGRAS_ADAPTACAO_INFINITA = [
    { id: 'resistencia', icone: '🛡️', rotulo: 'Resistência e imunidade a dano', dica: 'Cada golpe recebido conta para o elemento dele; com o número de golpes da tabela fica Resistente (50%) e depois Imune. Condições: 5 vezes dá vantagem para resistir, 6 deixa imune.' },
    { id: 'acerto', icone: '🎯', rotulo: '+8 de Acerto por turno', dica: 'No começo de cada turno seu, +8 de Acerto, acumulando até a luta acabar.' },
    { id: 'ca', icone: '🧱', rotulo: '+8 de Resistência por turno atingido', dica: 'No começo de cada turno seu, +8 de Resistência (CA) se você tomou algum golpe desde o turno anterior.' },
    { id: 'queda', icone: '💀', rotulo: 'Imune a tudo ao cair a 0 de Vida', dica: 'Ao chegar a 0 de Vida, fica imune a todos os elementos e condições que os inimigos já usaram nesta luta.' },
    { id: 'continuo', icone: '⏳', rotulo: 'Dano contínuo dura só 2 turnos', dica: 'Queimado, Sangrando, Envenenado e outros danos por turno saem depois de 2 turnos seus, e você fica imune a eles.' },
    { id: 'analise', icone: '🔎', rotulo: 'Analisar a luta', dica: 'Gasta Ações iguais à dificuldade para analisar a luta; ao terminar, o Mestre revela o melhor meio de vencer.' },
];
export const IDS_REGRAS_ADAPTACAO = REGRAS_ADAPTACAO_INFINITA.map(r => r.id);

export const BONUS_ACERTO_POR_TURNO = 8;
export const BONUS_CA_POR_TURNO = 8;
export const TURNOS_DANO_CONTINUO = 2;
export const PERCENTUAL_RESISTENTE = 50;
export const ESTADOS_PARA_RESISTIR = 5;
export const ESTADOS_PARA_IMUNIDADE = 6;
export const LIMITE_DIFICULDADE_ANALISE = 99;
const LIMITE_CONTAGEM = 9999;

// Golpes para Resistência e para Imunidade por categoria (lista do usuário). `imune: null` = só chega a Resistência.
// "Ataques básicos" = golpe sem elemento (Físico/Cinético) com arma comum/rara ou sem arma; "armas avançadas" = golpe sem elemento com
// arma de raridade Avançada (o Feed leva `armaRaridade`). Armas acima disso (Lendária, Espiritual, Fantasma Nobre) não estão na lista.
export const TABELA_ADAPTACAO_INFINITA = [
    { id: 'basicos', rotulo: 'Elementos básicos e ataques básicos', resiste: 2, imune: 4, niveis: ['basicos', 'fisico'] },
    { id: 'basicos_verdadeiros', rotulo: 'Elementos básicos verdadeiros e armas avançadas', resiste: 3, imune: 4, niveis: ['basicos_verdadeiros', 'armas_avancadas'] },
    { id: 'avancados', rotulo: 'Elementos avançados, Luz, Escuridão e Éter', resiste: 4, imune: 5, niveis: ['avancados', 'primordiais'] },
    { id: 'avancados_verdadeiros', rotulo: 'Elementos avançados verdadeiros, Infernal, Celestial e Caos', resiste: 5, imune: 6, niveis: ['avancados_verdadeiros', 'primordiais_verdadeiros'] },
    { id: 'absolutos', rotulo: 'Destruição, Criação e Cosmos', resiste: 6, imune: null, niveis: ['absolutos'] },
    { id: 'kekkei', rotulo: 'Kekkei Genkai e Kekkei Touta', resiste: 5, imune: 6, niveis: ['kekkei_genkai', 'kekkei_touta'] },
];
const LINHA_POR_NIVEL = new Map(TABELA_ADAPTACAO_INFINITA.flatMap(l => l.niveis.map(n => [n, l])));

const paraChave = (v) => String(v || '').replace(/[.#$[\]/]/g, '_');
const inteiro = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(LIMITE_CONTAGEM, n) : 0; };
const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// ---------- Regras ligadas ----------

export const regrasDaAdaptacao = (ficha) => objeto(ficha && ficha.combate && ficha.combate.adaptacaoRegras);
export const regraLigada = (ficha, id) => regrasDaAdaptacao(ficha)[id] === true;
export const algumaRegraLigada = (ficha) => IDS_REGRAS_ADAPTACAO.some(id => regraLigada(ficha, id));
// As regras que precisam ler os golpes do Feed (o contador do app do dono).
export const precisaContarGolpes = (ficha) => ['resistencia', 'ca', 'queda'].some(id => regraLigada(ficha, id));

// No RASCUNHO: liga/desliga uma regra (só o Mestre chama). Devolve true se mudou.
export function definirRegra(ficha, id, ligada) {
    if (!ficha || !IDS_REGRAS_ADAPTACAO.includes(id)) return false;
    if (!ficha.combate || typeof ficha.combate !== 'object') ficha.combate = {};
    const atual = { ...regrasDaAdaptacao(ficha) };
    if ((atual[id] === true) === !!ligada) return false;
    if (ligada) atual[id] = true; else delete atual[id];
    ficha.combate.adaptacaoRegras = atual;
    return true;
}

// ---------- Categoria de um golpe ----------

// A chave de contagem do golpe: '<nível>:<elemento>' ('basicos_verdadeiros:fogo', 'fisico:fisico'). Elemento sem nível na tabela de
// limites (Astrais, Magias, elementos da mesa) vira 'outro:<elemento>': conta para a regra da queda, mas não tem Resistência por golpes.
// Apelidos que a tabela de níveis não conhece ("Escuridão" é o Trevas do app).
const APELIDOS_INFINITOS = { escuridao: 'trevas', treva: 'trevas', eter: 'ether' };
const semAcento = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// Prefixos (sem acento) das raridades acima de "avançada": as do Arsenal (Lendária, Espiritual, Fantasma Nobre) e as do Relicário
// (Lendário, Mítico, Divino, Singular). Viram 'outro:arma_<prefixo>'.
const RARIDADES_FORA_DA_LISTA = ['lendari', 'espiritual', 'fantasma', 'mitic', 'divin', 'singular'];
export function chaveDoGolpe(elemento, armaRaridade = '') {
    const base = chaveElemento(elemento || '');
    const el = APELIDOS_INFINITOS[semAcento(base)] || base;
    if (!el || el === 'fisico' || el === 'cinetico' || el === 'neutro') {
        const raridade = semAcento(armaRaridade);
        if (raridade === 'avancada') return 'armas_avancadas:avancada';
        const fora = RARIDADES_FORA_DA_LISTA.find(r => raridade.startsWith(r));
        if (fora) return `outro:arma_${fora}`;
        return 'fisico:fisico';
    }
    const verdadeiro = /\sverdadeir[oa]\s*$/.test(semAcento(elemento));
    const nivel = getNivelLimiteDados(verdadeiro ? `${el} Verdadeiro` : el);
    return `${nivel ? nivel.id : 'outro'}:${paraChave(el)}`;
}

export const linhaDaChave = (chave) => LINHA_POR_NIVEL.get(String(chave || '').split(':')[0]) || null;

// ---------- Leitura do que já foi acumulado ----------

const tiposDe = (ficha) => objeto(ficha && ficha.combate && ficha.combate.adaptacaoTipos);
export const estadoDaLuta = (ficha) => objeto(ficha && ficha.combate && ficha.combate.adaptacaoInfinita);

// Resistência (50) ou Imunidade (100) contra um golpe do `elemento`, ou null. Lido por core/reducaoDano.js.
export function resistenciaInfinita(ficha, elemento, armaRaridade = '') {
    if (!algumaRegraLigada(ficha)) return null;
    const dados = tiposDe(ficha);
    const chave = chaveDoGolpe(elemento, armaRaridade);
    if (regraLigada(ficha, 'queda') && objeto(dados.imunes)[chave] === true) return { nome: 'Adaptação Infinita (imune ao que já usaram)', percentual: 100, chave };
    if (!regraLigada(ficha, 'resistencia')) return null;
    const linha = linhaDaChave(chave);
    const golpes = inteiro(objeto(dados.niveis)[chave]);
    if (!linha || golpes <= 0) return null;
    if (linha.imune && golpes >= linha.imune) return { nome: `Adaptação Infinita (imune, ${golpes} golpes)`, percentual: 100, chave };
    if (golpes >= linha.resiste) return { nome: `Adaptação Infinita (resistente, ${golpes} golpes)`, percentual: PERCENTUAL_RESISTENTE, chave };
    return null;
}

// +8 LITERAL (decisão do Mestre): o bônus de Acerto por turno e o de Resistência (CA) por turno atingido entram INTEIROS no total,
// somados depois da redução do atributo (core/engine.js > calcularAcerto e calcularCA), como a Proficiência. Antes eram efeitos BASE,
// que entram na redução e valiam bem menos que +8. `tipo`: 'acerto' ou 'resistencia'. 0 se a regra não estiver ligada.
export function bonusLiteralDaAdaptacao(ficha, tipo) {
    if (!ficha || !algumaRegraLigada(ficha)) return 0;
    const luta = estadoDaLuta(ficha);
    if (tipo === 'acerto') return regraLigada(ficha, 'acerto') ? BONUS_ACERTO_POR_TURNO * inteiro(luta.turnos) : 0;
    if (tipo === 'resistencia') return regraLigada(ficha, 'ca') ? BONUS_CA_POR_TURNO * inteiro(luta.atingido) : 0;
    return 0;
}

// Efeitos BASE para core/efeitosCondicionais.js > coletarEfeitos: imunidades/resistências a condições (o +8 de Acerto/Resistência é literal, acima).
export function efeitosDaAdaptacaoInfinita(ficha) {
    if (!algumaRegraLigada(ficha)) return [];
    const efeitos = [];
    const luta = estadoDaLuta(ficha);
    const dados = tiposDe(ficha);
    // +8 de Acerto / Resistência: LITERAIS, somados depois da redução (bonusLiteralDaAdaptacao, acima), não como efeito BASE.
    const imunes = new Set();
    const resistidos = new Set();
    if (regraLigada(ficha, 'resistencia')) {
        Object.entries(objeto(dados.estados)).forEach(([id, n]) => {
            const vezes = inteiro(n);
            if (vezes >= ESTADOS_PARA_IMUNIDADE) imunes.add(id);
            else if (vezes >= ESTADOS_PARA_RESISTIR) resistidos.add(id);
        });
    }
    if (regraLigada(ficha, 'queda')) Object.keys(objeto(dados.imunesEstados)).forEach(id => imunes.add(id));
    if (regraLigada(ficha, 'continuo')) Object.keys(objeto(luta.imuneDot)).forEach(id => imunes.add(id));
    imunes.forEach(id => efeitos.push({ nome: 'Adaptação Infinita: imune', atributo: 'imune_estado', propriedade: 'base', valor: 1, escopo: id }));
    resistidos.forEach(id => { if (!imunes.has(id)) efeitos.push({ nome: 'Adaptação Infinita: resiste', atributo: 'resiste_estado', propriedade: 'base', valor: 1, escopo: id }); });
    return efeitos;
}

// Resumo para o capítulo: [{ chave, rotulo, golpes, estado: 'resistente'|'imune'|'contando', faltam, linha }] e as condições.
export function resumoDaAdaptacaoInfinita(ficha, nomeDoEstado = (id) => id) {
    const dados = tiposDe(ficha);
    const luta = estadoDaLuta(ficha);
    const imunesQueda = objeto(dados.imunes);
    const elementos = Object.entries(objeto(dados.niveis)).map(([chave, n]) => {
        const golpes = inteiro(n);
        const linha = linhaDaChave(chave);
        const imunePorGolpes = !!(linha && linha.imune && golpes >= linha.imune);
        const resistente = !!(linha && golpes >= linha.resiste);
        const estado = imunePorGolpes || imunesQueda[chave] === true ? 'imune' : (resistente ? 'resistente' : 'contando');
        const alvo = !linha || estado === 'imune' ? null : (estado === 'resistente' ? linha.imune : linha.resiste);
        return { chave, rotulo: rotuloDaChave(chave), golpes, estado, faltam: alvo ? Math.max(0, alvo - golpes) : null, linha };
    }).filter(e => e.golpes > 0 || e.estado === 'imune')
        .sort((a, b) => b.golpes - a.golpes || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
    const estados = Object.entries(objeto(dados.estados)).map(([id, n]) => ({ id, rotulo: nomeDoEstado(id), vezes: inteiro(n) }))
        .filter(e => e.vezes > 0).sort((a, b) => b.vezes - a.vezes);
    return {
        elementos, estados,
        turnos: inteiro(luta.turnos), atingido: inteiro(luta.atingido),
        imunesDot: Object.keys(objeto(luta.imuneDot)), dot: objeto(luta.dot),
        imunesQueda: Object.keys(objeto(dados.imunesEstados)),
        caido: dados.caido === true,
    };
}

const NOMES_NIVEL = {
    basicos: '', basicos_verdadeiros: ' Verdadeiro', avancados: '', avancados_verdadeiros: ' Verdadeiro', primordiais: '',
    primordiais_verdadeiros: '', absolutos: '', astrais: '', kekkei_genkai: '', kekkei_touta: '', outro: '',
};
const NOME_DO_ELEMENTO = new Map(ELEMENTOS_SISTEMA.map(e => [e.id, e.nome]));
export function rotuloDaChave(chave) {
    const [nivel, el] = String(chave || '').split(':');
    if (nivel === 'fisico') return 'Físico (ataques básicos)';
    if (nivel === 'armas_avancadas') return 'Armas avançadas';
    if (nivel === 'outro' && String(el || '').startsWith('arma_')) return `Arma ${({ lendari: 'Lendária', espiritual: 'Espiritual', fantasma: 'Fantasma Nobre', mitic: 'Mítica', divin: 'Divina', singular: 'Singular' })[String(el).slice(5)] || ''}`.trim();
    const bruto = String(el || '').replace(/_/g, ' ');
    const nome = NOME_DO_ELEMENTO.get(el) || `${bruto.charAt(0).toUpperCase()}${bruto.slice(1)}`;
    return `${nome}${NOMES_NIVEL[nivel] || ''}`;
}

// ---------- Contagem (app do dono, no RASCUNHO; chamadas por hooks/useAdaptacaoPorTipo.js) ----------

// Soma os golpes recebidos (os mesmos que a Adaptação por tipo conta: { elemento }). Devolve true se mudou.
export function contarGolpesInfinitos(ficha, golpes) {
    if (!ficha || !ficha.combate || !Array.isArray(golpes) || golpes.length === 0) return false;
    const dados = ficha.combate.adaptacaoTipos;
    if (!dados) return false;
    const niveis = { ...objeto(dados.niveis) };
    golpes.forEach((g) => { const c = chaveDoGolpe(g && g.elemento, g && g.armaRaridade); niveis[c] = Math.min(LIMITE_CONTAGEM, inteiro(niveis[c]) + 1); });
    dados.niveis = niveis;
    dados.total = Math.min(1e9, inteiro(dados.total) + golpes.length);
    return true;
}

// Condições que SUBIRAM desde a última foto (cada subida = uma aplicação) e a regra da queda. `condicoes` = [{ id, stacks }].
// `vidaAtual` = Vida bruta de agora. Muta o RASCUNHO; devolve os textos para o aviso ([] se nada mudou). Precisa de adaptacaoTipos já criado.
export function contarEstadosEQueda(ficha, { condicoes = [], vidaAtual = null } = {}) {
    const textos = [];
    const dados = ficha && ficha.combate && ficha.combate.adaptacaoTipos;
    if (!dados) return textos;
    const foto = objeto(dados.fotoEstados);
    const agora = {};
    (Array.isArray(condicoes) ? condicoes : []).forEach((c) => { if (c && c.id) agora[paraChave(c.id)] = inteiro(c.stacks); });
    const mudouFoto = Object.keys({ ...foto, ...agora }).some(id => inteiro(foto[id]) !== inteiro(agora[id]));
    if (regraLigada(ficha, 'resistencia') || regraLigada(ficha, 'queda')) {
        const estados = { ...objeto(dados.estados) };
        let subiu = false;
        Object.entries(agora).forEach(([id, s]) => {
            if (s > inteiro(foto[id])) { estados[id] = Math.min(LIMITE_CONTAGEM, inteiro(estados[id]) + 1); subiu = true; }
        });
        if (subiu) dados.estados = estados;
    }
    if (mudouFoto) dados.fotoEstados = agora;
    const vida = vidaAtual === null || vidaAtual === undefined || vidaAtual === '' ? NaN : Number(vidaAtual);
    if (Number.isFinite(vida)) {
        if (vida <= 0 && dados.caido !== true && regraLigada(ficha, 'queda')) {
            dados.caido = true;
            const imunes = { ...objeto(dados.imunes) };
            Object.keys(objeto(dados.niveis)).forEach((k) => { imunes[k] = true; });
            dados.imunes = imunes;
            const imunesEstados = { ...objeto(dados.imunesEstados) };
            Object.keys(objeto(dados.estados)).forEach((k) => { imunesEstados[k] = true; });
            dados.imunesEstados = imunesEstados;
            textos.push(`💀 Adaptação Infinita: caiu a 0 de Vida e ficou imune a tudo que já usaram (${Object.keys(imunes).length} elemento(s), ${Object.keys(imunesEstados).length} condição(ões)).`);
        } else if (vida > 0 && dados.caido === true) dados.caido = false;
    }
    return textos;
}

// ---------- Análise da luta (nó próprio: ficha.combate.adaptacaoAnalise = { dificuldade, gastas }, gravado só pelo dono) ----------

export function analiseDaLuta(ficha) {
    const a = objeto(ficha && ficha.combate && ficha.combate.adaptacaoAnalise);
    const dificuldade = inteiro(a.dificuldade);
    return dificuldade > 0 ? { dificuldade, gastas: Math.min(dificuldade, inteiro(a.gastas)), concluida: inteiro(a.gastas) >= dificuldade } : null;
}

// No RASCUNHO: começa uma análise (dificuldade 1..99). Devolve true se começou.
export function comecarAnalise(ficha, dificuldade) {
    const d = Math.floor(Number(dificuldade));
    if (!ficha || !Number.isFinite(d) || d < 1) return false;
    if (!ficha.combate || typeof ficha.combate !== 'object') ficha.combate = {};
    ficha.combate.adaptacaoAnalise = { dificuldade: Math.min(LIMITE_DIFICULDADE_ANALISE, d), gastas: 0 };
    return true;
}

// No RASCUNHO: soma uma Ação gasta. Devolve { concluida, gastas, dificuldade } ou null (sem análise ou já concluída).
export function gastarAcaoNaAnalise(ficha) {
    const a = analiseDaLuta(ficha);
    if (!a || a.concluida) return null;
    const gastas = a.gastas + 1;
    ficha.combate.adaptacaoAnalise = { dificuldade: a.dificuldade, gastas };
    return { concluida: gastas >= a.dificuldade, gastas, dificuldade: a.dificuldade };
}

export function cancelarAnalise(ficha) {
    if (!ficha || !ficha.combate || ficha.combate.adaptacaoAnalise === undefined) return false;
    delete ficha.combate.adaptacaoAnalise;
    return true;
}

// Zera o que a luta acumulou no começo dos turnos e a análise (as regras ligadas ficam). Devolve true se havia algo.
// Os ganhos da Adaptação Infinita dentro de adaptacaoTipos (o marco, os golpes por tipo e o último golpe são da Adaptação por tipo e ficam).
// `fotoEstados` e `caido` são só retratos do agora: ficam, para zerar no meio da luta não recontar as condições ativas nem a queda.
export const CAMPOS_INFINITOS_EM_TIPOS = ['niveis', 'total', 'estados', 'imunes', 'imunesEstados'];
export function zerarAdaptacaoInfinita(ficha) {
    if (!ficha || !ficha.combate) return false;
    const c = ficha.combate;
    let tinha = c.adaptacaoInfinita !== undefined || c.adaptacaoAnalise !== undefined;
    delete c.adaptacaoInfinita;
    delete c.adaptacaoAnalise;
    if (c.adaptacaoTipos && typeof c.adaptacaoTipos === 'object') {
        CAMPOS_INFINITOS_EM_TIPOS.forEach((k) => { if (c.adaptacaoTipos[k] !== undefined) { tinha = true; delete c.adaptacaoTipos[k]; } });
    }
    return tinha;
}
