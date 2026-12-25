// ==========================================
// 🛡️ DOMÍNIO SIMPLES (etapa 3 da Expansão de Domínio) — lógica pura.
//   Um item do Grimório (normalmente uma Habilidade) marcado com `dominioSimples: { raio }`. Ligado, cria uma área pequena em volta
//   do usuário (acompanha o token). Efeitos de padrão (os especiais são os efeitos do próprio item):
//   • os golpes DO USUÁRIO contra quem está dentro ignoram as Resistências, e as Imunidades viram Resistência (50%);
//   • o usuário pode contra-atacar com a Reação quem o atacar de dentro da área;
//   • o usuário não sofre os efeitos negativos nem o Acerto Garantido das Expansões de Domínio.
//   O custo de manter fica no formulário do item (custo por turno).
// ==========================================
import { getPosicaoEntidade } from './alcance.js';
import { posicaoDentro, escalaDaCena, ehExpansao, estaDerrotado } from './expansaoDominio.js';
import { chavesDePlanosAbertos, emPlanosDiferentes } from './planoExpansao.js';
import { relacaoEntre } from './lados.js';
import { ehNomeFantasma } from './ilusoes.js';
// A regra "tem Domínio Simples ligado" que as Expansões usam mora em expansaoDominio.js (protegidoPorDominioSimples).

export const RAIO_DOMINIO_SIMPLES_PADRAO = 2;
export const RAIO_DOMINIO_SIMPLES_MAX = 10;
export const RESISTENCIA_NO_LUGAR_DA_IMUNIDADE = 50;
export const NOME_PASSO_DOMINIO_SIMPLES = 'Domínio Simples';

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function normalizarDominioSimples(bruto) {
    if (!bruto || typeof bruto !== 'object' || bruto.ativo === false) return null;
    const r = Math.floor(num(bruto.raio));
    // absorve: a energia gasta em golpes feitos de dentro da área vai para o dono (core/absorverGasto.js).
    return { raio: r > 0 ? Math.min(RAIO_DOMINIO_SIMPLES_MAX, r) : RAIO_DOMINIO_SIMPLES_PADRAO, ...(bruto.absorve === true ? { absorve: true } : {}) };
}

export const ehDominioSimples = (p) => !!(p && !ehExpansao(p) && normalizarDominioSimples(p.dominioSimples));

// O item de Domínio Simples ligado da ficha (o primeiro), ou null.
export function dominioSimplesAtivo(ficha) {
    if (!ficha || !Array.isArray(ficha.poderes)) return null;
    const p = ficha.poderes.find(x => x && x.ativa && ehDominioSimples(x));
    return p ? { poder: p, raio: normalizarDominioSimples(p.dominioSimples).raio } : null;
}

export const temDominioSimples = (ficha) => !!dominioSimplesAtivo(ficha);

// Área do Domínio Simples agora (centro = posição do usuário na cena). null sem Domínio ou sem posição.
export function areaDoDominioSimples(ficha, cenario) {
    const ds = dominioSimplesAtivo(ficha);
    if (!ds) return null;
    const cenaId = (cenario && cenario.ativa) || null;
    const pos = getPosicaoEntidade(ficha, cenaId);
    if (!pos) return null;
    return { cenaId: pos.cenaId || cenaId || 'default', x: num(pos.x), y: num(pos.y), z: num(pos.z), raio: ds.raio, poder: ds.poder };
}

// O Domínio Simples de `fichaDono` alcança `fichaAlvo` (que precisa estar na mesma cena, dentro do raio)?
export function dominioSimplesAlcanca(fichaDono, fichaAlvo, cenario) {
    if (!fichaDono || !fichaAlvo || fichaDono === fichaAlvo) return false;
    const area = areaDoDominioSimples(fichaDono, cenario);
    if (!area) return false;
    const pos = getPosicaoEntidade(fichaAlvo, area.cenaId);
    if (!pos || (pos.cenaId && pos.cenaId !== area.cenaId)) return false;
    return posicaoDentro(area, pos, escalaDaCena(cenario, area.cenaId));
}

// 👣 Inimigos que ENTRARAM no Domínio ou se MOVERAM dentro dele desde a última olhada. `antes` = Map nome -> 'cena,x,y,z' (mutado: passa a guardar
// o lugar de agora; quem ainda não estava nele, ou estava em outra cena, só é anotado). Só conta quem está na iniciativa, no mesmo plano e à vista (`ocultos` = tokens que o Mestre escondeu).
export function movimentosNoDominio(fichaDono, nomeDono, antes, fichas, cenario, ocultos = []) {
    const cenaId = (cenario && cenario.ativa) || 'default';
    const area = Number(fichaDono && fichaDono.iniciativa) > 0 ? areaDoDominioSimples(fichaDono, cenario) : null;
    const escondidos = new Set((Array.isArray(ocultos) ? ocultos : Object.values(ocultos || {})).map(String));
    const saida = [];
    let planos = null;
    Object.keys(fichas || {}).forEach((nome) => {
        const ficha = fichas[nome];
        const pos = nome !== nomeDono && ficha ? getPosicaoEntidade(ficha, cenaId) : null;
        if (!pos || (pos.cenaId || 'default') !== cenaId) { antes.delete(nome); return; }
        const agora = [cenaId, num(pos.x), num(pos.y), num(pos.z)].join(',');
        const era = antes.get(nome);
        antes.set(nome, agora);
        if (era === undefined || era === agora || era.split(',')[0] !== cenaId || !area || escondidos.has(nome)) return;
        if (!(Number(ficha.iniciativa) > 0) || ehNomeFantasma(nome) || estaDerrotado(ficha)) return;
        const escala = escalaDaCena(cenario, cenaId);
        if (!posicaoDentro(area, pos, escala) || relacaoEntre(cenario, fichaDono, ficha) !== 'hostil') return;
        if (!planos) planos = chavesDePlanosAbertos(fichas);
        if (emPlanosDiferentes(fichaDono, ficha, planos)) return;
        const [, x, y, z] = era.split(',');
        const jaDentro = posicaoDentro(area, { x: Number(x), y: Number(y), z: Number(z) }, escala);
        saida.push({ nome, como: jaDentro ? 'moveu' : 'entrou' });
    });
    return saida;
}

// Passos de redução (core/reducaoDano.js) de um golpe do dono do Domínio contra quem está dentro: Resistências e reduções
// somem; Imunidade (100% ou mais) vira Resistência de 50%; fraquezas (negativas) continuam. `atravessadas` (dos Tipos de Dano) é
// mantida como veio: o texto "X atravessou" é só dos Tipos de Dano.
export function passosSobDominioSimples(passos) {
    const lista = Array.isArray(passos) ? passos : [];
    const saida = [];
    lista.forEach((p) => {
        if (!p) return;
        if (p.fixo > 0) return; // redução de valor fixo também é defesa
        const pct = num(p.percentual);
        if (pct <= 0) { saida.push(p); return; }
        if (pct >= 100) saida.push({ ...p, nome: `${p.nome || 'Imunidade'} → Resistência (${NOME_PASSO_DOMINIO_SIMPLES})`, percentual: RESISTENCIA_NO_LUGAR_DA_IMUNIDADE });
    });
    if (lista.convertido) Object.defineProperty(saida, 'convertido', { value: lista.convertido, enumerable: false });
    Object.defineProperty(saida, 'atravessadas', { value: [...(lista.atravessadas || [])], enumerable: false, writable: true });
    return saida;
}
