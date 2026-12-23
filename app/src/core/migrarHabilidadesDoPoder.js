// ==========================================
// 🌳 MIGRAÇÃO: as Habilidades de dentro de um Poder (poder.habilidades, core/habilidadesPoder.js) viram itens próprios
// da lista do Grimório (ficha.poderes), com:
//   • categoria 'habilidade' e `uso: 'direto'` (core/usoDireto.js), os efeitos em `direto`;
//   • `nasceDe` = o Poder de onde vieram e, se precisavam do Poder ligado, o requisito "Poder ligado";
//   • o mesmo custo (cobrado ao usar), usos, recarga, Genjutsu e a mesma pasta do Poder.
// Os contadores (usos gastos e recarga em andamento) vêm junto. A migração é determinística (o id novo sai do id do
// Poder + o id da Habilidade): rodar duas vezes, ou em dois aparelhos ao mesmo tempo, dá o mesmo resultado.
// Funções puras; `migrarHabilidadesDosPoderes` muta o rascunho (use dentro de updateFicha).
// ==========================================
import { listarHabilidades, chaveDaHabilidade } from './habilidadesPoder.js';
import { normalizarDireto } from './usoDireto.js';
import { normalizarRecarga } from './recargaPoder.js';

// O id do item que nasce da Habilidade `habId` do Poder `poderId` (sem caracteres que o servidor recusa).
export const idMigrado = (poderId, habId) => `hbm_${poderId}_${habId}`.replace(/[.#$[\]/]/g, '-');

const temLegado = (p) => !!(p && p.habilidades && (Array.isArray(p.habilidades) ? p.habilidades.length : Object.keys(p.habilidades).length));
// O servidor pode devolver a lista como objeto ({0: ..., 1: ...}): conta também.
export const temHabilidadesAntigas = (ficha) => {
    const lista = ficha && ficha.poderes;
    return (Array.isArray(lista) ? lista : (lista && typeof lista === 'object' ? Object.values(lista) : [])).some(temLegado);
};

// O item novo de uma Habilidade antiga `h` do Poder `poder`.
export function itemDaHabilidade(h, poder) {
    const passiva = h.tipo === 'passiva';
    const ref = { id: poder.id, nome: String(poder.nome || '').slice(0, 60) };
    const item = {
        id: idMigrado(poder.id, h.id),
        nome: h.nome,
        descricao: h.descricao || '',
        categoria: 'habilidade',
        uso: 'direto',
        ativa: false,
        efeitos: [],
        efeitosPassivos: [],
        tipoAcao: passiva ? '' : (h.tipo || 'acao'),
        direto: normalizarDireto({ ...h, passiva }),
        nasceDe: { tipo: 'poder', ...ref },
    };
    if (!h.semPoderLigado) item.requisitos = [{ tipo: 'ligado', ref: { tipo: 'poder', ...ref } }];
    if (h.custo) item.custoPorTurno = Array.isArray(h.custo) ? h.custo : [h.custo];
    if (h.usosMax) { item.usosMax = h.usosMax; item.usosPor = h.usosPor || 'descanso'; }
    if (h.recargaTurnos) item.recargaTurnos = h.recargaTurnos;
    if (h.genjutsu) item.genjutsu = h.genjutsu;
    if (poder.pasta) item.pasta = poder.pasta;
    return item;
}

// Migra NO RASCUNHO da ficha. Devolve quantas Habilidades viraram itens (0 = nada mudou).
// Os itens novos entram no FIM da lista: os índices dos Poderes que já existem não mudam (gravações por caminho continuam certas).
export function migrarHabilidadesDosPoderes(ficha) {
    if (!ficha || !Array.isArray(ficha.poderes)) return 0;
    const existentes = new Set(ficha.poderes.filter(Boolean).map(p => String(p.id)));
    const novos = [];
    ficha.poderes.forEach((p) => {
        if (!temLegado(p)) return;
        listarHabilidades(p).forEach((h) => {
            const item = itemDaHabilidade(h, p);
            const chaveAntiga = chaveDaHabilidade(p.id, h.id);
            const combate = ficha.combate;
            // Contadores: usos gastos (mesmo mapa, chave nova) e recarga em andamento (vira a recarga do item).
            if (combate && combate.usosPoderes && combate.usosPoderes[chaveAntiga]) {
                if (!existentes.has(item.id)) combate.usosPoderes[item.id] = combate.usosPoderes[chaveAntiga];
                delete combate.usosPoderes[chaveAntiga];
            }
            if (combate && combate.recargasHab && chaveAntiga in combate.recargasHab) {
                const restante = normalizarRecarga(combate.recargasHab[chaveAntiga]);
                if (restante > 0 && !existentes.has(item.id)) item.recargaRestante = restante;
                delete combate.recargasHab[chaveAntiga];
            }
            if (existentes.has(item.id)) return;
            existentes.add(item.id);
            novos.push(item);
        });
        delete p.habilidades;
    });
    if (ficha.combate && ficha.combate.recargasHab && Object.keys(ficha.combate.recargasHab).length === 0) delete ficha.combate.recargasHab;
    novos.forEach(n => ficha.poderes.push(n));
    return novos.length;
}

// Versão para listas (biblioteca, modelos, importação): devolve { poderes, mudou } sem mexer na lista recebida.
export function migrarListaDePoderes(poderes) {
    if (!Array.isArray(poderes) || !poderes.some(temLegado)) return { poderes, mudou: false };
    const copia = { poderes: JSON.parse(JSON.stringify(poderes)) };
    migrarHabilidadesDosPoderes(copia);
    return { poderes: copia.poderes, mudou: true };
}

// 🧩 Um Poder novo que traz habilidades de dentro (o cartão da Sexta-Feira): devolve [Poder sem elas, ...um item por
// habilidade], prontos para entrar na lista. Não mexe no objeto recebido. Sem habilidades: [o próprio Poder].
export function separarHabilidadesDoPoder(poder) {
    if (!poder || !temLegado(poder)) return poder ? [poder] : [];
    const copia = JSON.parse(JSON.stringify(poder));
    const filhos = listarHabilidades(copia).map(h => itemDaHabilidade(h, copia));
    delete copia.habilidades;
    const vistos = new Set([String(copia.id)]);
    return [copia, ...filhos.filter((f) => { const k = String(f.id); if (vistos.has(k)) return false; vistos.add(k); return true; })];
}
