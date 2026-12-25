// ==========================================
// 🔓 TENTAR SE LIVRAR — lógica pura. Quem está preso (Imobilizado, Agarrado, Impedido, Paralisado...) gasta 1 Ação, escolhe o teste e rola;
// o Mestre vê o total e decide se ele se soltou (não há CD fixa: depende do que prende).
// 🌌 O Instinto Superior não desvia com o corpo preso, mas ajuda aqui: vantagem no teste, o melhor teste apontado e uma dica escrita pelo Mestre.
// Na ficha: combate.tentativaLivrar = { id, estado, teste, total, instinto } e combate.dicaInstinto = { prisoes, texto }.
// As duas somem quando a prisão acaba, por qualquer caminho (restosDePrisao, limpo pela BarraAgarrao).
// ==========================================
import { condicoesDaFicha, estadosEfetivos, modificadoresDeEstados } from './condicoes.js';
import { forcaDoInstinto, instintoAgeIncapacitado } from './instintoSuperior.js';
import { ehIdDaMesa, definicaoDaMesa } from './estadosDaMesa.js';
import { ehTesteValido } from './listaDeTestes.js';
import { preparoDoTeste, rolarTeste } from './testesFicha.js';

export const LIMITE_DICA = 200;
// Os testes que o Instinto compara para apontar o melhor.
export const TESTES_DO_CORPO = ['forca', 'destreza', 'constituicao', 'stamina', 'atletismo', 'acrobacia'];
// Travam o corpo pelo cansaço ou pela perda de sangue: não há de que se soltar.
const NAO_SE_SOLTA = new Set(['exausto', 'sangrando']);

// Incapacitado e sem um Instinto que aja mesmo assim: não há como tentar.
const semReacao = (ficha) => estadosEfetivos(ficha).incapacitado && !(instintoAgeIncapacitado(ficha) && forcaDoInstinto(ficha) > 0);

// Estados que prendem a ficha: [{ id, stacks, fonte? }]. Os que incapacitam só entram para quem o Instinto move mesmo assim.
export function estadosQuePrendem(ficha) {
    const lista = condicoesDaFicha(ficha).filter(c => !NAO_SE_SOLTA.has(c.id));
    if (lista.length === 0) return [];
    if (semReacao(ficha)) return [];
    return lista.filter((c) => {
        const m = modificadoresDeEstados({ condicoes: [c] });
        return m.semMovimento || c.id === 'impedido';
    });
}

// Vantagens que o Instinto dá no teste para se soltar.
export const ajudaDoInstinto = (ficha) => (semReacao(ficha) ? 0 : forcaDoInstinto(ficha));

// O teste do corpo em que a ficha tem mais chance.
export function melhorTesteParaSeLivrar(ficha) {
    const nota = (id) => {
        const p = preparoDoTeste(ficha, id);
        return p ? p.mod + p.prof + 3 * Math.sign(p.vant - p.desv) : -Infinity;
    };
    return TESTES_DO_CORPO.reduce((melhor, id) => (nota(id) > nota(melhor) ? id : melhor));
}

// Rola a tentativa. null = o estado não prende mais ou o teste não existe.
export function rolarTentativa(ficha, { estado, teste, rolar, agora = Date.now() } = {}) {
    if (!ehTesteValido(teste) || !estadosQuePrendem(ficha).some(c => c.id === estado)) return null;
    const instinto = ajudaDoInstinto(ficha);
    const r = rolarTeste(ficha, teste, { vantagem: instinto, ...(rolar ? { rolar } : {}) });
    return r ? { id: `liv_${agora.toString(36)}`, estado, teste, total: r.total, instinto: instinto > 0 } : null;
}

// A tentativa que espera o Mestre (null = nenhuma, ou o personagem já se soltou).
export function tentativaPendente(ficha) {
    const t = ficha && ficha.combate && ficha.combate.tentativaLivrar;
    if (!t || typeof t !== 'object' || !t.id || !ehTesteValido(t.teste)) return null;
    return estadosQuePrendem(ficha).some(c => c.id === t.estado) ? { ...t, total: Number(t.total) || 0 } : null;
}

// O que prende agora ("estado:quem prendeu"): a dica vale enquanto durar ao menos uma das prisões para as quais foi escrita.
const prisoesDe = (ficha) => estadosQuePrendem(ficha).map(c => `${c.id}:${c.fonte || ''}`);
const dicaVale = (ficha, d) => Array.isArray(d.prisoes) && prisoesDe(ficha).some(p => d.prisoes.includes(p));

export function criarDica(ficha, texto) {
    const limpo = String(texto || '').trim().slice(0, LIMITE_DICA);
    const prisoes = prisoesDe(ficha);
    return limpo && prisoes.length > 0 ? { prisoes, texto: limpo } : null;
}

// A dica do Mestre para a prisão atual ('' = nenhuma, ou o Instinto não age).
export function dicaDoInstinto(ficha) {
    const d = ficha && ficha.combate && ficha.combate.dicaInstinto;
    if (!d || typeof d.texto !== 'string' || ajudaDoInstinto(ficha) <= 0) return '';
    return dicaVale(ficha, d) ? d.texto.slice(0, LIMITE_DICA) : '';
}

// Campos de `combate` que sobraram de uma prisão que já acabou. Na dúvida, não sobra nada: incapacitado por um momento, a prisão continua;
// e sem o catálogo de condições da mesa (ainda carregando) não dá para saber se uma delas prende.
export function restosDePrisao(ficha) {
    const c = ficha && ficha.combate;
    if (!c || (!c.tentativaLivrar && !c.dicaInstinto) || semReacao(ficha)) return [];
    if (condicoesDaFicha(ficha).some(e => ehIdDaMesa(e.id) && !definicaoDaMesa(e.id))) return [];
    return [
        ...(c.tentativaLivrar && !tentativaPendente(ficha) ? ['tentativaLivrar'] : []),
        ...(c.dicaInstinto && !dicaVale(ficha, c.dicaInstinto) ? ['dicaInstinto'] : [])
    ];
}

// O que o Mestre tem a resolver: quem tentou se soltar e quem, preso, tem o Instinto (pode receber uma dica).
export function listarPresos(fichas) {
    return Object.entries(fichas || {}).map(([nome, ficha]) => {
        if (!ficha || !Array.isArray(ficha.condicoes) || ficha.condicoes.length === 0) return null;
        const estados = estadosQuePrendem(ficha);
        if (estados.length === 0) return null;
        const tentativa = tentativaPendente(ficha);
        const instinto = ajudaDoInstinto(ficha) > 0;
        return tentativa || instinto ? { nome, estados, tentativa, instinto, dica: dicaDoInstinto(ficha) } : null;
    }).filter(Boolean);
}
