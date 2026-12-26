// ==========================================
// 🎮 HUD 3D, etapa (c): a barra de ações do jogador, no estilo de Baldur's Gate 3, embaixo da tela cheia do 3D
// (components/mapa/MapaHotbar3D.jsx). Só mostra o que a ficha já tem pronto; criar e editar continuam nas abas da ficha.
// Lógica pura: monta os slots de cada aba e as páginas de 10 (teclas 1-9 e 0).
// ==========================================
import { descreverAtaqueSalvo, formulaDesatualizada } from './ataquesSalvos';
import { combosDaFicha } from './combos';
import { CATEGORIAS_PODER } from './categoriasPoder';
import { corDoElemento, COR_NEUTRA } from './efeitosPoder3D';
import { custoMagiaComDominio } from './dominios';
import { elementosInatosDaFicha } from './energiasDaFicha';
import { chaveReliquiaEmUso, temAcessoReliquia, reliquiaEstaEquipada } from './acessoArmaEspiritual';
import { estadoEfetivoDaArma } from './armaEspiritualEfeitos';
import { danoDaArmaEspiritual, ID_ARMA_ESPIRITUAL } from './armaEspiritualDano';
import { nomeDaArmaComForma } from './formasDaArma';
import { motivoContratoImpede } from './contratoArma';

export const ABAS_HOTBAR = [
    { id: 'ataques', nome: 'Ataques' },
    { id: 'grimorio', nome: 'Grimório' },
    { id: 'armas', nome: 'Armas' },
    { id: 'formas', nome: 'Formas' },
    { id: 'combos', nome: 'Combos' },
];

// Id do lugar da barra na tela cheia (MapaPalco3D.jsx cria; MapaHotbar3D.jsx entra nele por portal).
export const ID_LUGAR_HOTBAR = 'mapa-3d-hud-baixo';

export const SLOTS_POR_PAGINA = 10;
export const TECLAS_HOTBAR = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

// Traços SVG 24×24 do mockup do HUD.
export const ICONES_HOTBAR = {
    espada: 'M4 20l10-10M14 4l6 6-8 8-6-6z',
    raio: 'M13 2L4 14h7l-1 8 9-12h-7z',
    livro: 'M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-7a3 3 0 0 0-3 3',
    escudo: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    chama: 'M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
    mascara: 'M3 8c3-2 15-2 18 0 0 6-4 10-9 10S3 14 3 8zM8 11h2M14 11h2',
    vazio: 'M12 8v8M8 12h8',
};

const lista = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
const nomeOu = (v, padrao) => (typeof v === 'string' && v.trim() ? v.trim() : padrao);
const curto = (texto, max = 140) => {
    const t = typeof texto === 'string' ? texto.trim() : '';
    return t.length > max ? t.slice(0, max - 1) + '…' : t;
};
const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const casas = (n) => `Alcance ${n} casa${n === 1 ? '' : 's'}`;
const categoriaDe = (id) => CATEGORIAS_PODER.find(c => c.id === id) || null;

function slotsAtaques(ficha, contexto) {
    const cfg = ficha?.ataqueConfig || {};
    const salvos = lista(cfg.ataquesSalvos).map((a, i) => {
        const resumo = descreverAtaqueSalvo(a, { ficha, ...contexto });
        const detalhes = [];
        if (resumo?.arma) detalhes.push(`Arma: ${resumo.arma.nome}${resumo.arma.atributos.length ? ' (' + resumo.arma.atributos.join(' + ') + ')' : ''}`);
        (resumo?.itens || []).forEach(it => detalhes.push(`${it.tipo === 'tecnica' ? 'Técnica' : 'Habilidade'}: ${it.nome}${it.comoPoder ? ' · como Poder' : ''}${it.ativo ? '' : ' (inativa)'}`));
        return {
            chave: 'a' + (a.id ?? 'i' + i), tipo: 'salvo', rotuloTipo: 'Ataque salvo', nome: nomeOu(a.nome, 'Ataque sem nome'), icone: 'raio',
            detalhes, aviso: resumo && resumo.faltando > 0 ? `${resumo.faltando} habilidade(s) desligada(s)` : '', item: a,
        };
    });
    const formulas = lista(cfg.formulasSalvas).map((f, i) => ({
        chave: 'f' + (f.id ?? 'i' + i), tipo: 'formula', rotuloTipo: 'Fórmula salva', nome: nomeOu(f.nome, 'Fórmula sem nome'), icone: 'espada',
        detalhes: [f.formula ? `Dano: ${curto(String(f.formula), 60)}` : ''].filter(Boolean),
        aviso: formulaDesatualizada(f) ? 'Fórmula antiga: refaça com 💾 Salvar Ataque' : '', item: f,
    }));
    return [...salvos, ...formulas];
}

function slotsGrimorio(ficha) {
    const inatos = elementosInatosDaFicha(ficha);
    return lista(ficha?.ataquesElementais).map((m, i) => {
        // 🎚️ Custo já com o desconto do Domínio do elemento (o mesmo que o golpe drena).
        const custo = custoMagiaComDominio(ficha, m, inatos.includes(String(m.elemento || 'Neutro').toLowerCase().trim())).custo;
        const alcance = numero(m.alcanceQuad);
        return {
            chave: 'm' + (m.id ?? 'i' + i), tipo: 'tecnica', rotuloTipo: `Técnica elemental${m.elemento ? ' · ' + m.elemento : ''}`, nome: nomeOu(m.nome, 'Técnica sem nome'),
            icone: m.tipoMecanica === 'suporte' ? 'escudo' : 'chama', ativo: !!m.equipado,
            elemento: typeof m.elemento === 'string' ? m.elemento.trim() : '', cor: corDoElementoOuNada(m.elemento),
            detalhes: [custo > 0 ? `Custo ${custo}` : '', alcance > 0 ? casas(alcance) : '', curto(m.descricao)].filter(Boolean),
            aviso: m.equipado ? '' : 'Não memorizada', item: m,
        };
    });
}

// Cor do slot pelo elemento (a mesma dos efeitos de poder no 3D); sem elemento conhecido: sem cor própria.
function corDoElementoOuNada(elemento) {
    const cor = elemento ? corDoElemento(elemento) : COR_NEUTRA;
    return cor === COR_NEUTRA ? '' : cor;
}

const NOMES_ESTADO_ARMA = { base: 'Base', verdadeira: 'Forma Verdadeira', fantasma: 'Fantasma Nobre' };

// ⚔️ A Arma Espiritual (Relicário > Altar da Relíquia) também é uma arma equipável: entra na aba Armas para quem tem
// acesso a ela. Equipar/desequipar usa o MESMO flag do Altar (armaEspiritual.equipada); o dano dela soma ao da arma comum.
// ⚜️ Com Fantasma Nobre, o cartão é o da relíquia em uso (core/acessoArmaEspiritual.js: uma por vez).
function slotArmaEspiritual(ficha) {
    const chave = chaveReliquiaEmUso(ficha);
    const arma = ficha && ficha[chave];
    if (!arma || typeof arma !== 'object' || !temAcessoReliquia(ficha, chave)) return null;
    const equipada = reliquiaEstaEquipada(ficha, chave);
    const rotuloReliquia = chave === 'fantasmaNobre' ? 'Fantasma Nobre' : 'Arma Espiritual';
    // O cartão mostra o estado e o dado que ela teria equipada (as mesmas regras do golpe: core/armaEspiritualDano.js).
    const comoEquipada = { ...ficha, [chave]: { ...arma, equipada: true } };
    const estado = estadoEfetivoDaArma(comoEquipada) || 'base';
    const dado = danoDaArmaEspiritual(comoEquipada);
    const alcance = numero(arma.alcance);
    return {
        chave: 'w:' + ID_ARMA_ESPIRITUAL, tipo: 'arma', espiritual: true, trancada: !!arma.trancadaParaJogador,
        // Com uma forma de combate em uso (core/formasDaArma.js) o nome mostra qual: "Excalibur (Katana)".
        rotuloTipo: `${rotuloReliquia} · ${NOMES_ESTADO_ARMA[estado]}`, nome: nomeDaArmaComForma(comoEquipada), icone: 'espada',
        ativo: equipada,
        detalhes: [dado ? `Dano ${dado.qtd}d${dado.faces}` : 'Sem dado de dano', alcance > 0 ? casas(alcance) : '',
            arma.contrato === true ? 'Contrato: em uso, não deixa empunhar outra arma' : 'Soma ao dano da arma comum'].filter(Boolean),
        aviso: equipada ? '' : 'Não equipada', item: { id: ID_ARMA_ESPIRITUAL, nome: nomeOu(arma.nome, rotuloReliquia) },
    };
}

function slotsArmas(ficha) {
    const espiritual = slotArmaEspiritual(ficha);
    return [...(espiritual ? [espiritual] : []), ...slotsArmasDoInventario(ficha)];
}

function slotsArmasDoInventario(ficha) {
    return lista(ficha?.inventario).filter(i => i.tipo === 'arma').map((a, i) => {
        const qtd = numero(a.dadosQtd); const faces = numero(a.dadosFaces); const alcance = numero(a.alcance);
        const contrato = a.equipado ? '' : motivoContratoImpede(ficha, a);
        return {
            chave: 'w' + (a.id ?? 'i' + i), tipo: 'arma', rotuloTipo: `Arma${a.armaTipo ? ' · ' + a.armaTipo : ''}`, nome: nomeOu(a.nome, 'Arma sem nome'), icone: 'espada',
            ativo: !!a.equipado,
            detalhes: [qtd > 0 && faces > 0 ? `Dano ${qtd}d${faces}` : '', alcance > 0 ? casas(alcance) : '', a.raridade ? `Raridade: ${a.raridade}` : ''].filter(Boolean),
            aviso: a.equipado ? '' : (contrato ? 'Contrato da Arma Espiritual' : 'Não equipada'), item: a,
            // 📜 Contrato da Arma Espiritual (core/contratoArma.js): com ela em uso, a arma comum não vai para a mão.
            ...(contrato ? { impedida: contrato } : {}),
        };
    });
}

function slotsFormas(ficha) {
    return lista(ficha?.poderes).map((p, i) => {
        const cat = categoriaDe(p.categoria);
        return {
            chave: 'p' + (p.id ?? 'i' + i), tipo: 'poder', rotuloTipo: cat ? cat.singular : 'Habilidade', nome: nomeOu(p.nome, 'Sem nome'),
            icone: cat && cat.ehForma ? 'mascara' : 'livro', ativo: !!p.ativa,
            detalhes: [curto(p.descricao)].filter(Boolean), aviso: p.ativa ? '' : 'Desligada', item: p,
        };
    });
}

function slotsCombos(ficha) {
    return combosDaFicha(ficha).map(c => {
        const golpes = [c.iniciador, ...c.passos].map(g => g && g.nome).filter(Boolean);
        return {
            chave: 'c' + c.id, tipo: 'combo', rotuloTipo: 'Combo', nome: nomeOu(c.nome, 'Combo sem nome'), icone: 'raio',
            detalhes: [`${1 + c.passos.length} golpe(s)`, golpes.length ? golpes.join(' → ') : '', curto(c.descricao)].filter(Boolean),
            aviso: '', item: c,
        };
    });
}

// Os slots de uma aba. `contexto` = { poderesAtivos, magiasOfensivas, armaEquipada } do AtaqueFormContext (só Ataques usa).
export function slotsDaAba(ficha, aba, contexto = {}) {
    if (!ficha) return [];
    if (aba === 'ataques') return slotsAtaques(ficha, contexto);
    if (aba === 'grimorio') return slotsGrimorio(ficha);
    if (aba === 'armas') return slotsArmas(ficha);
    if (aba === 'formas') return slotsFormas(ficha);
    if (aba === 'combos') return slotsCombos(ficha);
    return [];
}

// Quantos itens cada aba tem (para os números nas abas e para saber se vale mostrar a barra).
export function contagemPorAba(ficha, contexto = {}) {
    const total = {};
    ABAS_HOTBAR.forEach(a => { total[a.id] = slotsDaAba(ficha, a.id, contexto).length; });
    return total;
}

// A aba aberta de começo: a escolhida, se ela tiver algo; senão a primeira com algo; senão a escolhida mesmo.
export function abaInicial(contagem, escolhida = 'ataques') {
    if (contagem && contagem[escolhida] > 0) return escolhida;
    const comAlgo = ABAS_HOTBAR.find(a => contagem && contagem[a.id] > 0);
    return comAlgo ? comAlgo.id : escolhida;
}

export const totalDePaginas = (qtd) => Math.max(1, Math.ceil((Number(qtd) || 0) / SLOTS_POR_PAGINA));

// Os 10 lugares de uma página (null = vazio), com a página corrigida para dentro do que existe.
export function paginaDeSlots(slots, pagina = 0) {
    const total = totalDePaginas(slots ? slots.length : 0);
    const atual = Math.min(Math.max(0, Math.floor(Number(pagina) || 0)), total - 1);
    const inicio = atual * SLOTS_POR_PAGINA;
    const itens = (slots || []).slice(inicio, inicio + SLOTS_POR_PAGINA);
    while (itens.length < SLOTS_POR_PAGINA) itens.push(null);
    return { itens, pagina: atual, total };
}

// ==========================================
// 🎮 Etapa (d): o que o clique (ou a tecla 1-0) faz em cada slot.
//   ataque salvo / fórmula → abre as opções do golpe (Shift: rola direto); precisa do Acerto (ou "Ignorar trava").
//   técnica elemental      → memoriza / esquece.
//   arma                   → a equipada ataca (precisa do Acerto; Shift desequipa, como no Livro); outra é equipada.
//   poder (forma etc.)     → liga / desliga (cobra a Ação ao ligar).
//   combo                  → só fixa o cartão (combo não tem execução própria no Mapa).
// ==========================================
export function acaoDoSlot(slot, { liberado = false, ehMestre = false } = {}) {
    if (!slot) return { tipo: 'nada', bloqueado: true, dica: '' };
    if (slot.tipo === 'salvo' || slot.tipo === 'formula') {
        return liberado
            ? { tipo: 'opcoes', bloqueado: false, dica: 'Clique: escolher energia e usar · Shift+clique: rola direto' }
            : { tipo: 'opcoes', bloqueado: true, dica: 'Acerte o alvo primeiro (ou marque "Ignorar trava")' };
    }
    if (slot.tipo === 'tecnica') return { tipo: 'memorizar', bloqueado: false, dica: slot.ativo ? 'Clique: esquecer a técnica' : 'Clique: memorizar a técnica' };
    if (slot.tipo === 'arma') {
        // A Arma Espiritual que o Mestre travou: o jogador não equipa nem desequipa (ataca normalmente se já estiver equipada).
        const travada = !!slot.espiritual && !!slot.trancada && !ehMestre;
        if (!slot.ativo && slot.impedida) return { tipo: 'equipar', bloqueado: true, dica: slot.impedida };
        if (!slot.ativo) return travada
            ? { tipo: 'equipar', bloqueado: true, dica: 'O Mestre travou a Arma Espiritual' }
            : { tipo: 'equipar', bloqueado: false, dica: 'Clique: equipar esta arma' };
        if (travada) return liberado
            ? { tipo: 'atacarArma', bloqueado: false, dica: 'Clique: atacar com a arma · o Mestre travou equipar/desequipar' }
            : { tipo: 'atacarArma', bloqueado: true, dica: 'Acerte o alvo primeiro (ou marque "Ignorar trava") · o Mestre travou equipar/desequipar' };
        return liberado
            ? { tipo: 'atacarArma', bloqueado: false, dica: 'Clique: atacar com a arma · Shift+clique: desequipar' }
            : { tipo: 'atacarArma', bloqueado: true, dica: 'Acerte o alvo primeiro (ou marque "Ignorar trava") · Shift+clique: desequipar' };
    }
    if (slot.tipo === 'poder') return { tipo: 'ligar', bloqueado: false, dica: slot.ativo ? 'Clique: desligar' : 'Clique: ligar (gasta a Ação dela)' };
    if (slot.tipo === 'combo') return { tipo: 'fixar', bloqueado: false, dica: 'Clique: fixar o cartão' };
    return { tipo: 'nada', bloqueado: true, dica: '' };
}

// Tecla → posição na página: '1'..'9' → 0..8 e '0' → 9. Qualquer outra → -1.
export function indiceDaTecla(tecla) {
    const i = TECLAS_HOTBAR.indexOf(String(tecla));
    return i;
}

// ==========================================
// ✨ Qualidade de vida para fichas grandes (100+ técnicas, formas e poderes):
//   ⭐ Fixados: os slots que o jogador fixou (botão direito) numa aba própria, na ordem em que fixou, guardados por
//      personagem neste computador (localStorage 'rpgHotbar3D_<nome>').
//   🔎 Busca: procura em TODAS as abas pelo nome, tipo e elemento (sem acento, sem maiúscula).
//   🎨 Grimório: filtro pelos elementos que a ficha tem (só aparece com mais de um).
// ==========================================
export const ABA_FIXADOS = 'fixados';
export const MAX_FIXADOS = 30;
export const PREFIXO_FIXADOS = 'rpgHotbar3D_';

// Todos os slots de todas as abas, cada um com a aba de onde veio.
export function slotsDeTodas(ficha, contexto = {}) {
    if (!ficha) return [];
    return ABAS_HOTBAR.flatMap(a => slotsDaAba(ficha, a.id, contexto).map(s => ({ ...s, aba: a.id })));
}

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Busca: cada palavra digitada precisa aparecer no nome, no tipo ou no elemento (ordem livre).
export function buscarSlots(slots, busca) {
    const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
    if (palavras.length === 0) return Array.isArray(slots) ? slots : [];
    return (Array.isArray(slots) ? slots : []).filter(s => {
        if (!s) return false;
        const texto = semAcento(`${s.nome} ${s.rotuloTipo} ${s.elemento || ''}`);
        return palavras.every(p => texto.includes(p));
    });
}

// Elementos do Grimório, com quantos de cada (na ordem em que aparecem). Sem elemento não entra.
export function elementosDosSlots(slots) {
    const mapa = new Map();
    (Array.isArray(slots) ? slots : []).forEach(s => {
        if (!s || !s.elemento) return;
        const chave = semAcento(s.elemento);
        const atual = mapa.get(chave);
        if (atual) atual.quantidade += 1;
        else mapa.set(chave, { id: chave, nome: s.elemento, cor: s.cor || '', quantidade: 1 });
    });
    return [...mapa.values()];
}

export function filtrarPorElemento(slots, elemento) {
    if (!elemento) return Array.isArray(slots) ? slots : [];
    return (Array.isArray(slots) ? slots : []).filter(s => s && semAcento(s.elemento) === elemento);
}

// Os fixados, na ordem em que foram fixados (o que sumiu da ficha some daqui também).
export function slotsFixados(todos, chaves) {
    const porChave = new Map((Array.isArray(todos) ? todos : []).map(s => [s.chave, s]));
    return (Array.isArray(chaves) ? chaves : []).map(c => porChave.get(c)).filter(Boolean);
}

// Fixa ou solta um slot (no máximo MAX_FIXADOS: o mais antigo sai para caber o novo).
export function alternarFixado(chaves, chave) {
    const lista = (Array.isArray(chaves) ? chaves : []).filter(c => typeof c === 'string');
    if (!chave) return lista;
    if (lista.includes(chave)) return lista.filter(c => c !== chave);
    return [...lista, chave].slice(-MAX_FIXADOS);
}

const chaveDosFixados = (nome) => PREFIXO_FIXADOS + String(nome || '').replace(/[.#$[\]/]/g, '_');

export function lerFixados(nome, armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    if (!nome || !armazenamento) return [];
    try {
        const v = JSON.parse(armazenamento.getItem(chaveDosFixados(nome)) || '[]');
        return Array.isArray(v) ? v.filter(c => typeof c === 'string').slice(-MAX_FIXADOS) : [];
    } catch (erro) { return []; }
}

export function salvarFixados(nome, chaves, armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    if (!nome || !armazenamento) return;
    try { armazenamento.setItem(chaveDosFixados(nome), JSON.stringify((Array.isArray(chaves) ? chaves : []).slice(-MAX_FIXADOS))); } catch (erro) { /* sem espaço/privado: só não lembra */ }
}
