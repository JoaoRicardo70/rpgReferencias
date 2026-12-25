// ==========================================
// 📜 CONTRATO DA ARMA ESPIRITUAL — lógica pura. Com `ficha.armaEspiritual.contrato = true`, quem está com a Arma Espiritual em uso não
// empunha outra arma: equipar uma arma comum é recusado, e equipar a Espiritual desequipa a comum.
// Exceção: armas marcadas no Arsenal como geradas pelo próprio poder (item.geradaPorPoder) podem ser empunhadas.
// O efeito `ignora_contrato` (base, valor 1) suspende o contrato enquanto estiver valendo ("Conversão de Contrato": um Poder com usos
// 1 por cena); quando ele acaba, a arma comum sai da mão.
// ==========================================
import { estadoEfetivoDaArma } from './armaEspiritualEfeitos.js';
import { reliquiaEmUso, nomePadraoReliquia } from './acessoArmaEspiritual.js';
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from './vitals.js';

export const ATRIBUTO_IGNORA_CONTRATO = 'ignora_contrato';

// Arma gerada pela própria energia/poder (ex.: uma arma criada por uma Habilidade) não conta: o contrato permite.
const ehArmaComum = (i) => !!i && typeof i === 'object' && i.geradaPorPoder !== true && (i.tipo === 'arma' || (i.tipo === 'artefato' && !!String(i.armaTipo || '').trim()));

export function contratoEmVigor(ficha) {
    const r = reliquiaEmUso(ficha); // o contrato é da relíquia em uso (Arma Espiritual ou Fantasma Nobre)
    if (!r || r.contrato !== true || !estadoEfetivoDaArma(ficha)) return false;
    return !valoresDeEfeitos(ficha, ATRIBUTO_IGNORA_CONTRATO, { contexto: montarContextoDeCombate(ficha) }).some(v => v > 0);
}

// Por que este item não pode ser equipado agora ('' = pode).
export function motivoContratoImpede(ficha, item) {
    if (!ehArmaComum(item) || !contratoEmVigor(ficha)) return '';
    const r = reliquiaEmUso(ficha) || {};
    const nome = (typeof r.nome === 'string' && r.nome.trim()) || (nomePadraoReliquia(ficha) === 'Fantasma Nobre' ? 'o Fantasma Nobre' : 'a Arma Espiritual');
    return `O contrato com ${nome} não deixa empunhar outra arma. Desequipe-a primeiro ou ligue algo que ignore o contrato.`;
}

// Quais itens estão equipados, para saber depois o que mudou (gravações por caminho: gatilhos e início de turno).
export const fotoDoEquipado = (ficha) => (ficha && Array.isArray(ficha.inventario) ? ficha.inventario.map(i => !!(i && i.equipado)) : []);
export function caminhosDoEquipado(foto, ficha) {
    const caminhos = [];
    fotoDoEquipado(ficha).forEach((agora, i) => {
        if (agora === foto[i]) return;
        ['equipado', 'formaAtivaId', 'configAtivaId'].forEach((c) => { if (ficha.inventario[i][c] !== undefined) caminhos.push(`inventario/${i}/${c}`); });
    });
    return caminhos;
}

// Nomes do que estava equipado na foto e saiu da mão (ligar, desligar e começar o turno só desequipam pelo contrato).
export const guardadasDesde = (foto, ficha) => (ficha && Array.isArray(ficha.inventario) ? ficha.inventario.filter((i, k) => i && foto[k] && !i.equipado).map(i => i.nome || 'Arma') : []);

// Tira da mão as armas comuns que o contrato não permite. Muda a ficha no lugar (rascunho Immer); devolve os nomes.
export function cumprirContrato(ficha) {
    const armas = ficha && Array.isArray(ficha.inventario) ? ficha.inventario.filter(i => ehArmaComum(i) && i.equipado) : [];
    if (armas.length === 0 || !contratoEmVigor(ficha)) return [];
    const antes = capturarMaximosAtuais(ficha);
    armas.forEach((i) => { i.equipado = false; i.formaAtivaId = null; i.configAtivaId = null; });
    rescalarVitaisProporcional(ficha, antes);
    return armas.map(i => i.nome || 'Arma');
}
