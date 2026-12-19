// ==========================================
// 🤖 SEXTA-FEIRA NO MAPA — ferramentas (function calling) que olham e mexem no Mapa, lógica pura.
//
// A Sexta-Feira não lê o Firebase por conta própria aqui: o Mapa (MapaFormProvider, sempre montado) publica na store
// o que QUEM PERGUNTA está vendo agora (`mapaSexta`: cena exibida, escala e os personagens visíveis, já sem tokens
// ocultos, ilusões aplicadas e vultos de quem está cego) e as ações que ele pode fazer (`acoesSextaMapa`). Assim ela
// nunca conta a um jogador onde está algo que ele não vê.
//
// Ações:
//   - marcar_no_mapa: o mesmo "Olhem aqui" do 3D (5 s para todos). Inofensivo e passageiro: não pede confirmação.
//   - mudar_clima: só Mestre, e o Mestre confirma numa caixa antes (o modelo pode ter sido induzido por texto).
// As distâncias usam a mesma conta da régua e do alcance dos golpes (core/regua3D.js → core/alcance.js).
// ==========================================
import { medirRegua, textoDaRegua } from './regua3D.js';
import { getAlcanceMaximo } from './alcance.js';
import { HORAS, CLIMAS, climaDaCena } from './clima3D.js';

const LIMITE_POSICOES = 40;
const IDS_HORAS = HORAS.map(h => h.id);
const IDS_CLIMAS = CLIMAS.map(c => c.id);

export const DECLARACOES_ACOES = [
    {
        name: 'posicoes_no_mapa',
        description: 'Onde está cada personagem que quem pergunta vê no Mapa (cena exibida agora), com a distância até ele em casas e metros e se está no alcance do golpe dele.',
        parameters: { type: 'OBJECT', properties: {} },
    },
    {
        name: 'medir_distancia',
        description: 'Distância no Mapa entre dois personagens (mesma conta do alcance dos golpes: casas, metros, diferença de altura) e, se a origem for quem pergunta, se o destino está no alcance.',
        parameters: {
            type: 'OBJECT',
            properties: {
                ate: { type: 'STRING', description: 'Personagem de destino.' },
                de: { type: 'STRING', description: 'Personagem de origem (vazio = quem pergunta).' },
            },
            required: ['ate'],
        },
    },
    {
        name: 'marcar_no_mapa',
        description: 'Marca para toda a mesa, por 5 segundos, a casa onde está um personagem no Mapa 3D ("Olhem aqui"). Use quando pedirem para marcar, apontar ou mostrar alguém no mapa.',
        parameters: {
            type: 'OBJECT',
            properties: { alvo: { type: 'STRING', description: 'Personagem a marcar.' } },
            required: ['alvo'],
        },
    },
    {
        name: 'mudar_clima',
        description: `SÓ o Mestre: muda a hora do dia e/ou o clima da cena exibida no Mapa 3D. O Mestre confirma antes. Horas: ${IDS_HORAS.join(', ')}. Climas: ${IDS_CLIMAS.join(', ')}. O que não for informado fica como está.`,
        parameters: {
            type: 'OBJECT',
            properties: {
                hora: { type: 'STRING', description: IDS_HORAS.join(', ') },
                clima: { type: 'STRING', description: IDS_CLIMAS.join(', ') },
            },
        },
    },
];

export const NOMES_ACOES = DECLARACOES_ACOES.map(d => d.name);
export const ACOES_SO_MESTRE = ['mudar_clima'];

const normalizar = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Personagem visível pelo nome (exato, depois parcial único). null se não houver ou se for ambíguo.
export function acharNoMapa(tokens, nome) {
    const alvo = normalizar(nome);
    const lista = Array.isArray(tokens) ? tokens.filter(t => t && t.nome) : [];
    if (!alvo) return null;
    const exato = lista.find(t => normalizar(t.nome) === alvo);
    if (exato) return exato;
    const parciais = lista.filter(t => normalizar(t.nome).includes(alvo));
    return parciais.length === 1 ? parciais[0] : null;
}

// O próprio personagem de quem pergunta: só pelo nome EXATO (um parcial poderia achar "Ananias" para "Ana").
export function acharEuNoMapa(tokens, meuNome) {
    const alvo = normalizar(meuNome);
    if (!alvo) return null;
    return (Array.isArray(tokens) ? tokens : []).find(t => t && t.nome && normalizar(t.nome) === alvo) || null;
}

// Hora/clima pedidos → ids conhecidos ("Tempestade", "manhã" não existe → null).
export function lerOpcao(valor, ids) {
    const v = normalizar(valor);
    if (!v) return null;
    return ids.find(id => normalizar(id) === v) || null;
}

// Ficha usada para o alcance de quem está na origem: a própria, ou (Mestre) a de qualquer um.
function alcanceDe(estado, nome) {
    const eu = normalizar(nome) === normalizar(estado.meuNome);
    const ficha = eu ? estado.minhaFicha : (estado.isMestre ? estado.personagens?.[nome] : null);
    return ficha ? getAlcanceMaximo(ficha, { padrao: null }) : null;
}

function medidaPublica(medida, nomeAlvo) {
    return {
        casas: medida.casas,
        metros: medida.metros,
        diferencaDeAltura: medida.subida,
        ...(medida.alcance !== null ? { alcance: medida.alcance, noAlcance: medida.dentro } : {}),
        texto: textoDaRegua(medida, nomeAlvo),
    };
}

const SEM_MAPA = { erro: 'O Mapa ainda não carregou nesta tela: abra a aba Mapa uma vez e pergunte de novo.' };

// `estado`: { meuNome, isMestre, minhaFicha, personagens, mapa } — `mapa` é a store `mapaSexta`:
//   { cenaId, cenaNome, escala, hora, clima, tokens: [{ nome, x, y, z }] } ou null.
// `acoes`: a store `acoesSextaMapa` ({ marcar({ x, y, z }) → ping | null, definirClima(cenaId, hora, clima) → bool })
//   + `confirmar({ titulo, mensagem, textoConfirmar })` → Promise<bool> (caixa do Mestre).
export async function executarAcaoMapa(nome, args, estado = {}, acoes = {}) {
    const a = args || {};
    const mapa = estado.mapa;
    try {
        if (ACOES_SO_MESTRE.includes(nome) && !estado.isMestre) return { erro: 'Só o Mestre pode fazer isso.' };
        if (!mapa) return SEM_MAPA;
        const tokens = Array.isArray(mapa.tokens) ? mapa.tokens : [];
        const escala = Number(mapa.escala) > 0 ? Number(mapa.escala) : 1.5;
        const eu = acharEuNoMapa(tokens, estado.meuNome);
        switch (nome) {
            case 'posicoes_no_mapa': {
                const alcance = eu ? alcanceDe(estado, eu.nome) : null;
                const personagens = tokens.slice(0, LIMITE_POSICOES).map((t) => {
                    const item = { nome: t.nome, casa: { x: t.x, y: t.y }, alturaMetros: Math.max(0, Number(t.z) || 0) };
                    if (eu && t !== eu) {
                        const m = medirRegua(eu, t, escala, alcance);
                        if (m) item.distancia = medidaPublica(m);
                    }
                    if (t === eu) item.voce = true;
                    return item;
                });
                return {
                    cena: mapa.cenaNome || mapa.cenaId || 'desconhecida',
                    metrosPorCasa: escala,
                    personagens,
                    ...(eu ? {} : { observacao: 'Quem pergunta não está nesta cena do Mapa, então não há distâncias.' }),
                    ...(tokens.length > LIMITE_POSICOES ? { cortado: `Mostrando ${LIMITE_POSICOES} de ${tokens.length}.` } : {}),
                };
            }
            case 'medir_distancia': {
                const origem = a.de ? acharNoMapa(tokens, a.de) : eu;
                if (!origem) return { erro: a.de ? `Não vejo "${a.de}" no Mapa.` : 'Quem pergunta não está nesta cena do Mapa.' };
                const destino = acharNoMapa(tokens, a.ate);
                if (!destino) return { erro: `Não vejo "${a.ate || ''}" no Mapa. Use posicoes_no_mapa para ver os nomes.` };
                const m = medirRegua(origem, destino, escala, alcanceDe(estado, origem.nome));
                if (!m) return { erro: 'Não consegui medir essa distância.' };
                return { de: origem.nome, ate: destino.nome, ...medidaPublica(m, destino.nome) };
            }
            case 'marcar_no_mapa': {
                const alvo = acharNoMapa(tokens, a.alvo);
                if (!alvo) return { erro: `Não vejo "${a.alvo || ''}" no Mapa. Use posicoes_no_mapa para ver os nomes.` };
                if (typeof acoes.marcar !== 'function') return SEM_MAPA;
                const ping = acoes.marcar({ x: alvo.x, y: alvo.y, z: Number(alvo.z) || 0 });
                if (!ping) return { erro: 'Acabei de marcar algo: espere um instante e peça de novo.' };
                return { ok: true, marcado: alvo.nome, casa: { x: alvo.x, y: alvo.y }, instrucao: 'Diga em poucas palavras que marcou no mapa para todos por 5 segundos.' };
            }
            case 'mudar_clima': {
                const hora = lerOpcao(a.hora, IDS_HORAS);
                const clima = lerOpcao(a.clima, IDS_CLIMAS);
                if ((a.hora && !hora) || (a.clima && !clima)) return { erro: `Opções válidas — horas: ${IDS_HORAS.join(', ')}; climas: ${IDS_CLIMAS.join(', ')}.` };
                if (!hora && !clima) return { erro: 'Diga a hora do dia, o clima, ou os dois.' };
                if (typeof acoes.definirClima !== 'function' || typeof acoes.confirmar !== 'function') return SEM_MAPA;
                const atual = climaDaCena(mapa);
                const nova = { hora: hora || atual.hora, clima: clima || atual.clima };
                const rotulo = (lista, id) => (lista.find(x => x.id === id) || {}).rotulo || id;
                const ok = await acoes.confirmar({
                    titulo: '🌦️ Mudar o clima da cena?',
                    mensagem: `A Sexta-Feira quer deixar "${mapa.cenaNome || mapa.cenaId}" assim: ${rotulo(HORAS, nova.hora)} · ${rotulo(CLIMAS, nova.clima)}.`,
                    textoConfirmar: 'Mudar',
                });
                if (!ok) return { erro: 'O Mestre não confirmou: nada mudou.' };
                // A cena confirmada (a da caixa), mesmo que o Mestre troque de cena com a caixa aberta.
                if (acoes.definirClima(mapa.cenaId, nova.hora, nova.clima) === false) return { erro: 'Não consegui mudar o clima dessa cena.' };
                return { ok: true, cena: mapa.cenaNome || mapa.cenaId, hora: nova.hora, clima: nova.clima };
            }
            default:
                return { erro: `Ferramenta desconhecida: ${nome}` };
        }
    } catch (err) {
        return { erro: `Falha ao usar o Mapa (${err?.message || 'erro desconhecido'}).` };
    }
}

// O que o Mapa publica para a Sexta: só personagens que quem pergunta VÊ (vultos de outros ficam de fora) e a cena.
export function visaoDoMapaParaSexta({ tokens3D, meuNome, cenaId, cena } = {}) {
    const tokens = (Array.isArray(tokens3D) ? tokens3D : [])
        .filter(t => t && t.nome && (!t.vulto || t.nome === meuNome))
        .map(t => ({ nome: t.nome, x: Math.round(Number(t.x) || 0), y: Math.round(Number(t.y) || 0), z: Math.max(0, Number(t.z) || 0) }));
    const c = climaDaCena(cena);
    return { cenaId: cenaId || 'default', cenaNome: (cena && cena.nome) || cenaId || 'default', escala: Number(cena && cena.escala) > 0 ? Number(cena.escala) : 1.5, hora: c.hora, clima: c.clima, tokens };
}

// Chave curta para só republicar quando algo que a Sexta usa muda.
export function chaveDaVisao(visao) {
    if (!visao) return '';
    return `${visao.cenaId}|${visao.escala}|${visao.hora}|${visao.clima}|${visao.tokens.map(t => `${t.nome}:${t.x},${t.y},${t.z}`).join(';')}`;
}
