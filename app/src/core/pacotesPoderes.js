// ==========================================
// 📦 PACOTES PRONTOS DE PODERES (lógica pura). Como core/pacotesTecnicas.js, mas para o Grimório (ficha.poderes): transcrições da
// ficha do Natsu (Terra 0, LV20) que vêm com o app, para o Mestre pôr no Grimório Supremo como modelos e/ou entregar a um personagem.
// O texto bruto está no formato do Círculo de Invocação (core/importadorIA.js) e passa pela MESMA validação (efeitos, multiplicadores,
// habilidades de dentro, gatilhos). Os gatilhos chegam como "opcional" (o jogo pergunta antes de disparar).
// Entregar nunca mexe no que a ficha já tem: só acrescenta os que faltam e, nos que já existem SEM texto, completa a descrição, as
// habilidades de dentro que faltam e os gatilhos (se não tiver nenhum) (efeitos, multiplicadores e valores ajustados à mão ficam como estão).
// ==========================================
import { viraPoderDireto } from './multiplicadorComoPoder.js';
import natsuPoderes from './pacotes/natsuPoderes.json';
import { prepararItemImportado, montarPoderFinal } from './importadorIA.js';
import { listarModelos, limparParaModelo, LIMITE_DESCRICAO_MODELO } from './modelosCapacidade.js';
import { TIPO_PODER } from './ensinar.js';
import { LIMITE_HABILIDADES } from './habilidadesPoder.js';

const DOMINIO = ['Réquiem da Singularidade', 'Reino Carmesim', 'Oto Patama'];
const FENIX = ['Fênix Negra', 'Fênix', 'Fênix Azul', 'Fênix Roxa', 'Fênix Amarela', 'Fênix Verde', 'Fênix Branca', 'Fênix Vermelha', 'Fênix do Apocalipse'];
const separar = (lista, nomes, dentro) => lista.filter(p => nomes.includes(p.nome) === dentro);

export const PACOTES_PODERES = [
    {
        id: 'natsu-fenix',
        rotulo: 'Fênix do Natsu',
        descricao: 'As 8 Fênix (Negra, Criação, Azul, Roxa, Amarela, Verde, Branca e Vermelha) com passivas, ativas e a Volta das Cinzas, e a forma Fênix do Apocalipse.',
        bruto: separar(natsuPoderes.poderes, FENIX, true),
    },
    {
        id: 'natsu-oculares',
        rotulo: 'Oculares do Natsu',
        descricao: "Byakugan, Mangekyou Byakugan Eterno, Olhos Straach e Senju, Sharingan 4T, Supremo Mangekyou Sharingan Eterno (com o Susano'o por fases), os Rinnegans, o Rinne-Sharingan, o Olho da Marca da Morte e a Fusão 1.",
        bruto: natsuPoderes.poderes.filter(p => !FENIX.includes(p.nome) && !DOMINIO.includes(p.nome)),
    },
    {
        id: 'natsu-dominio',
        rotulo: 'Expansão do Natsu',
        descricao: 'Réquiem da Singularidade (antigo Domínio Absoluto da Morte, Aberta) e as Expansões vistas que têm texto no documento (Reino Carmesim, Oto Patama). Quem já tem o Domínio Absoluto da Morte ganha só o nome novo; nada mais muda.',
        bruto: separar(natsuPoderes.poderes, DOMINIO, true),
    },
];

// Nome para comparar: sem acento, sem maiúscula, sem apelido entre aspas nem lado do olho entre parênteses
// ("Sharingan 4T "Choku tomoe” (Olho direito)" = "sharingan 4t"; "Fenix Negra" = "Fênix Negra").
export function chavePoder(v) {
    return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/\([^)]*\)/g, ' ').replace(/["“”'‘’][^"“”'‘’]*["“”'‘’]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
const chavesDoItem = (p) => [p && p.nome, ...((p && Array.isArray(p.aliases)) ? p.aliases : []), ...((p && Array.isArray(p.antigos)) ? p.antigos : [])].map(chavePoder).filter(Boolean);

// Os poderes de um pacote já no formato de ficha.poderes (sem id). Só os válidos. `aliases` (só no pacote): outros nomes do mesmo poder
// numa ficha (ex.: "Sharingan 4 Tomões"), para não entregar de novo o que já existe com outro nome.
export function poderesDoPacote(pacote) {
    const bruto = pacote && Array.isArray(pacote.bruto) ? pacote.bruto : [];
    return bruto.map((b, i) => {
        const r = prepararItemImportado(b, 'poder');
        if (!r.valido || !r.objeto || !String(r.objeto.nome || '').trim()) return null;
        const { id, ...poder } = montarPoderFinal(r.objeto, 'pacote'); // eslint-disable-line no-unused-vars
        // Ids das habilidades de dentro FIXOS (a validação sorteia ids novos a cada leitura): duas leituras dão o mesmo poder.
        const prefixo = `pac_${(pacote && pacote.id) || 'p'}_${i}`;
        if (Array.isArray(poder.habilidades)) poder.habilidades = poder.habilidades.map((h, j) => ({ ...h, id: `${prefixo}_h${j}` }));
        if (Array.isArray(poder.gatilhos)) poder.gatilhos = poder.gatilhos.map((g, j) => ({ ...g, id: `${prefixo}_g${j}` }));
        if (b.pasta) poder.pasta = String(b.pasta);
        if (Array.isArray(b.aliases) && b.aliases.length) poder.aliases = b.aliases.map(String);
        // `antigos` (só no pacote): nomes que o poder já teve. Quem ainda tem o nome antigo recebe só o nome novo.
        if (Array.isArray(b.antigos) && b.antigos.length) poder.antigos = b.antigos.map(String);
        return poder;
    }).filter(Boolean);
}

const semAliases = (p) => { const { aliases, antigos, ...resto } = p; return resto; }; // eslint-disable-line no-unused-vars

// O modelo genérico tira as notas do dono (notasIA): elas vão para o fim da descrição, para não se perderem.
export function itemParaModelo(poder) {
    const p = JSON.parse(JSON.stringify(semAliases(poder || {})));
    const notas = String(p.notasIA || '').trim();
    if (notas && !String(p.descricao || '').includes(notas)) p.descricao = `${String(p.descricao || '').trim()}\n\n📝 ${notas}`.slice(0, LIMITE_DESCRICAO_MODELO);
    return p;
}

const chaveModelo = (v) => chavePoder(String(v || '').trim().slice(0, 60));
const modelosDePoder = (modelos) => listarModelos(modelos).filter(m => m.tipo === TIPO_PODER);

// Quais ainda não existem como modelo no Grimório Supremo (pelo nome, sem acento/apelido).
// Um modelo com nome antigo (ex.: Domínio Absoluto da Morte) conta como já existente: não cria um segundo ao lado.
export function poderesForaDosModelos(poderes, modelos) {
    const nomes = new Set(modelosDePoder(modelos).map(m => chaveModelo(m.item.nome)));
    return (Array.isArray(poderes) ? poderes : []).filter(p => ![p.nome, ...(Array.isArray(p.antigos) ? p.antigos : [])].some(n => nomes.has(chaveModelo(n))));
}

// Ordena as chaves e tira null, undefined, [] e {} (o Realtime Database não guarda vazios: o modelo volta sem eles).
export function semVazios(v) {
    if (Array.isArray(v)) { const a = v.map(semVazios).filter(x => x !== undefined); return a.length ? a : undefined; }
    if (v && typeof v === 'object') {
        const e = Object.keys(v).sort().map(k => [k, semVazios(v[k])]).filter(([, x]) => x !== undefined);
        return e.length ? Object.fromEntries(e) : undefined;
    }
    return v === null ? undefined : v;
}

const semIds = (v) => (Array.isArray(v) ? v.map(semIds) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).filter(k => k !== 'id').map(k => [k, semIds(v[k])])) : v);

// Modelos do pacote que já existem mas ficaram diferentes do pacote: [{ poder, modelo }] para "Atualizar modelos".
export function modelosDesatualizados(poderes, modelos) {
    const porNome = new Map(modelosDePoder(modelos).map(m => [chaveModelo(m.item.nome), m]));
    // Sem os ids: as habilidades/formas de dentro ganham ids novos a cada leitura do pacote (não é mudança de conteúdo).
    const campos = (o) => JSON.stringify(semVazios(semIds(limparParaModelo(o, TIPO_PODER))) ?? null);
    return (Array.isArray(poderes) ? poderes : []).map((p) => {
        // Modelo ainda com o nome antigo (ex.: Domínio Absoluto da Morte): é oferecido para atualizar, já com o nome novo.
        const antigo = !porNome.get(chaveModelo(p.nome)) && (Array.isArray(p.antigos) ? p.antigos : []).map(n => porNome.get(chaveModelo(n))).find(Boolean);
        const modelo = porNome.get(chaveModelo(p.nome)) || antigo;
        if (!modelo) return null;
        if (antigo) return { poder: p, modelo };
        return campos(modelo.item) === campos({ ...itemParaModelo(p), nome: modelo.item.nome }) ? null : { poder: p, modelo };
    }).filter(Boolean);
}

// O poder da ficha que corresponde a um do pacote (pelo nome ou por um dos aliases), ou null.
function achouNaFicha(ficha, poder) {
    const lista = ficha && Array.isArray(ficha.poderes) ? ficha.poderes : [];
    const chaves = new Set(chavesDoItem(poder));
    return lista.find(p => p && chaves.has(chavePoder(p.nome))) || null;
}

const semTexto = (p) => !String((p && p.descricao) || '').trim();
const nomesDasHabilidades = (p) => new Set((Array.isArray(p && p.habilidades) ? p.habilidades : []).map(h => chavePoder(h && h.nome)));
const habilidadesQueFaltam = (naFicha, poder) => {
    const tem = nomesDasHabilidades(naFicha);
    return (Array.isArray(poder.habilidades) ? poder.habilidades : []).filter(h => !tem.has(chavePoder(h.nome)));
};

// Os novos que valem JÁ ao entrar (efeitos "sempre", mesmo desligados): [{ nome, efeitos: ['Acerto +80', ...] }].
export function passivasQueValemJa(novos) {
    return (Array.isArray(novos) ? novos : []).map((p) => {
        const lista = (Array.isArray(p.efeitosPassivos) ? p.efeitosPassivos : []).filter(e => e && e.atributo)
            .map(e => `${e.nome ? `${e.nome} (${e.atributo})` : e.atributo} ${/^m/.test(String(e.propriedade)) ? 'x' : '+'}${e.valor}`);
        return lista.length ? { nome: p.nome, efeitos: lista } : null;
    }).filter(Boolean);
}

// Passivas que a atualização acrescenta a poderes que já estão na ficha (também valem na hora, mesmo desligados).
export function passivasDaAtualizacao(atualizar) {
    return passivasQueValemJa((Array.isArray(atualizar) ? atualizar : [])
        .filter(a => a && a.faltam && Array.isArray(a.faltam.efeitosPassivos) && a.faltam.efeitosPassivos.length)
        .map(a => ({ nome: (a.naFicha && a.naFicha.nome) || (a.poder && a.poder.nome), efeitosPassivos: a.faltam.efeitosPassivos })));
}

const comNomeAntigo = (naFicha, poder) => Array.isArray(poder.antigos) && poder.antigos.map(chavePoder).includes(chavePoder(naFicha && naFicha.nome));

// 🔄 Efeitos do pacote que o poder da ficha ainda não tem, lista a lista (efeitos e efeitosPassivos), comparando pelo nome.
// O sufixo " → Poder" (core/multiplicadorComoPoder.js) não conta no nome. O que o jogador escreveu ou mudou à mão fica como está.
// Só entram as mecânicas além dos números (Redução de Custo, Redução de Dano, vantagens, imunidades, percepção, ações...):
// Acerto, Evasiva, Resistência, CA, Status, energias e Poder direto de um poder que já está na ficha são do jogador (a Fênix e o
// Rinnegan do Natsu têm os valores dele) e nunca ganham outro igual. E não entra um efeito cujo "lugar" (atributo + propriedade
// + escopo) a ficha já ocupa com outro nome.
const chaveDoEfeito = (e) => String((e && e.nome) || '').replace(/\s*→\s*poder\s*$/i, '').trim().toLowerCase();
const lugarDoEfeito = (e) => {
    const prop = String((e && e.propriedade) || '').toLowerCase();
    const atr = String((e && e.atributo) || '').toLowerCase();
    if (atr === 'poder_direto' || viraPoderDireto(e)) return `poder_direto|${prop}`;
    if (prop === 'efetividade_cura' || prop === 'cura_percentual') return 'cura_percentual'; // % de cura: antigo e novo ocupam o mesmo lugar
    return `${atr}|${prop}|${String((e && e.escopo) || '').toLowerCase()}`;
};
const MECANICAS_ATUALIZAVEIS = new Set(['reducao_dano', 'reducao_dano_fixa', 'vantagem', 'desvantagem', 'desvantagem_atacante', 'piso_d20',
    'imune_estado', 'resiste_estado', 'imune_sneak', 'imune_surpresa', 'ver_energia_escondida', 'detectar_ilusao', 'detectar_ilusao_dano',
    'sentir_presenca', 'perceber_sem_visao', 'percepcao_poder', 'acao_padrao', 'acao_bonus', 'acao_reacao', 'margem_critico',
    'margem_critico_fatal', 'critico_automatico', 'acerto_automatico', 'converter_elemento', 'expertise',
    'vantagem_garantida', 'desvantagem_resistencia_inimigos', 'movimento_km', 'amplificar', 'amplificar_status']);
const PROPRIEDADES_ATUALIZAVEIS = new Set(['reducaocusto', 'efetividade_cura', 'cura_percentual']);
const ehAtualizavel = (e) => PROPRIEDADES_ATUALIZAVEIS.has(String((e && e.propriedade) || '').toLowerCase()) || MECANICAS_ATUALIZAVEIS.has(String((e && e.atributo) || '').toLowerCase());
const LISTAS_DE_EFEITO = ['efeitos', 'efeitosPassivos'];
export function efeitosQueFaltam(naFicha, poder) {
    const saida = {};
    LISTAS_DE_EFEITO.forEach((lista) => {
        const doPacote = Array.isArray(poder && poder[lista]) ? poder[lista] : [];
        if (!doPacote.length) return;
        // Nome e lugar valem para o poder inteiro: o mesmo efeito já escrito na outra lista (ativo x passivo) não entra de novo.
        const daFicha = LISTAS_DE_EFEITO.flatMap(l => (Array.isArray(naFicha && naFicha[l]) ? naFicha[l].filter(Boolean) : []));
        const nomes = new Set(daFicha.map(chaveDoEfeito));
        const lugares = new Set(daFicha.map(lugarDoEfeito));
        const faltam = doPacote.filter(e => e && ehAtualizavel(e) && chaveDoEfeito(e) && !nomes.has(chaveDoEfeito(e)) && !lugares.has(lugarDoEfeito(e)));
        if (faltam.length) saida[lista] = faltam;
    });
    return saida;
}

// O que entregar faria nessa ficha: { novos: [poder], completar: [{ poder, naFicha }], renomear: [{ poder, naFicha }],
// atualizar: [{ poder, naFicha, faltam }] } — "atualizar" = já existe e o pacote ganhou efeitos que ele ainda não tem.
// "Completar" = já existe na ficha sem descrição: ganha o texto, as habilidades de dentro que faltam e (se não tiver nenhum) as formas e os gatilhos.
export function planoDeEntrega(ficha, poderes) {
    const novos = [];
    const completar = [];
    const renomear = [];
    const atualizar = [];
    (Array.isArray(poderes) ? poderes : []).forEach((p) => {
        const naFicha = achouNaFicha(ficha, p);
        if (!naFicha) { novos.push(p); return; }
        if (comNomeAntigo(naFicha, p)) renomear.push({ poder: p, naFicha });
        if (semTexto(naFicha) && (String(p.descricao || '').trim() || habilidadesQueFaltam(naFicha, p).length)) completar.push({ poder: p, naFicha });
        const faltam = efeitosQueFaltam(naFicha, p);
        if (Object.keys(faltam).length) atualizar.push({ poder: p, naFicha, faltam });
    });
    return { novos, completar, renomear, atualizar };
}

// Entrega na ficha (mutável, dentro do Immer). Devolve { novos, completados, renomeados, atualizados }. Os novos entram desligados.
export function adicionarPoderesNaFicha(ficha, poderes, prefixoId = Date.now()) {
    if (!ficha) return { novos: 0, completados: 0, renomeados: 0, atualizados: 0 };
    if (!Array.isArray(ficha.poderes)) ficha.poderes = [];
    const plano = planoDeEntrega(ficha, poderes);
    const base = Number(prefixoId) || Date.now();
    plano.novos.forEach((p, i) => {
        const novo = montarPoderFinal(semAliases(p), base + i);
        novo.ativa = false;
        ficha.poderes.push(novo);
    });
    plano.completar.forEach(({ poder }) => {
        const alvo = ficha.poderes.find(x => x && chavesDoItem(poder).includes(chavePoder(x.nome)));
        if (!alvo || !semTexto(alvo)) return;
        if (String(poder.descricao || '').trim()) alvo.descricao = poder.descricao;
        const faltam = habilidadesQueFaltam(alvo, poder);
        if (!Array.isArray(alvo.habilidades)) alvo.habilidades = [];
        const vagas = Math.max(0, LIMITE_HABILIDADES - alvo.habilidades.length);
        faltam.slice(0, vagas).forEach((h, i) => alvo.habilidades.push({ ...JSON.parse(JSON.stringify(h)), id: `${h.id || 'hab'}_pac${base}_${i}` }));
        // Formas de dentro (ex.: fases do Susano'o) só se a ficha não tem nenhuma nesse poder; ids novos e únicos.
        if ((!Array.isArray(alvo.formas) || alvo.formas.length === 0) && Array.isArray(poder.formas) && poder.formas.length) {
            alvo.formas = montarPoderFinal({ formas: poder.formas }, `${base}_c${alvo.id}`).formas;
        }
        if (!String(alvo.notasIA || '').trim() && String(poder.notasIA || '').trim()) alvo.notasIA = poder.notasIA;
        // Gatilhos só se a ficha não tem nenhum nesse poder: chegam como "opcional" e desarmados (nada dispara sem o jogador armar).
        if ((!Array.isArray(alvo.gatilhos) || alvo.gatilhos.length === 0) && Array.isArray(poder.gatilhos) && poder.gatilhos.length) alvo.gatilhos = JSON.parse(JSON.stringify(poder.gatilhos));
    });
    // Nome antigo (ex.: Domínio Absoluto da Morte): só o nome muda; efeitos, texto e configuração ficam.
    plano.renomear.forEach(({ poder }) => {
        const alvo = ficha.poderes.find(x => x && comNomeAntigo(x, poder));
        if (alvo) alvo.nome = poder.nome;
    });
    // 🔄 Efeitos novos do pacote entram no fim de cada lista; nada é apagado nem trocado.
    plano.atualizar.forEach(({ naFicha: alvo, faltam }) => {
        Object.entries(faltam).forEach(([lista, efeitos]) => {
            if (!Array.isArray(alvo[lista])) alvo[lista] = [];
            efeitos.forEach(e => alvo[lista].push(JSON.parse(JSON.stringify(e))));
        });
    });
    return { novos: plano.novos.length, completados: plano.completar.length, renomeados: plano.renomear.length, atualizados: plano.atualizar.length };
}
