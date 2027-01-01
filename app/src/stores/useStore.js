import { lerPersonaEscolhida, gravarPersonaEscolhida } from '../core/personasIA';
import { combinarConfigSexta } from '../core/chavesSexta';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { migrarPassivasParaPoderes } from '../core/utils.js';
import { normalizarProficienciaPorEnergia } from '../core/proficienciaEnergia.js';
import { temAcessoArmaEspiritual } from '../core/acessoArmaEspiritual.js';
import { migrarEsteticaGrimorio } from '../core/grimorioEstetica.js';
import { migrarHabilidadesDeRaca } from '../core/racas.js';
import { migrarHabilidadesDosPoderes, temHabilidadesAntigas } from '../core/migrarHabilidadesDoPoder.js';
import { lerModoNavegacao, salvarModoNavegacao, lerLarguraGaveta, CHAVE_LARGURA_GAVETA, ABA_HUB } from '../core/modoNavegacao.js';
import { telaEhDeCelular, ABA_INICIAL_CELULAR } from '../core/telaCelular.js';
import { lerModoAusente, gravarModoAusente } from '../core/modoAusente.js';
import { consertarDominiosAninhados } from '../core/dominios';

// ✍️ Rascunhos da Sexta-Feira abertos ao mesmo tempo (um lote tem até 10 cartões).
const MAX_RASCUNHOS_SEXTA = 12;

// Campos que carregarDadosFicha trata um a um (com padrão ou migração). Todo o resto fora de `fichaPadrao` é copiado como veio.
const CAMPOS_COM_CARGA_PROPRIA = new Set(['donoDaFicha', 'ascensaoBase', 'iniciativa', 'proficienciaBase', 'proficiencias', 'proficienciaPorEnergia', 'divisores',
    'statusPoolAlocado', 'combate', 'ataqueConfig', 'avatar', 'bio', 'afinidades', 'condicoes', 'duracaoEstados', 'estetica', 'labels', 'pv', 'pm',
    'multiplicadorVida', 'multiplicadorMorte', 'multiplicadorForcaPrestigio', 'multiplicadorForcaAscensao', 'esteticaGrimorio', 'habilidades', 'formas',
    'armaEspiritual', 'notas', 'posicao', 'inventario', 'poderes', 'ataquesElementais', 'passivas', 'seresSelados', 'hierarquia', 'cores', 'dominios', 'acoes']);

// Campo que a carga copia como veio (fora da ficha padrão e sem tratamento próprio).
const campoSemPadrao = (ch) => !Object.prototype.hasOwnProperty.call(fichaPadrao, ch) && !CAMPOS_COM_CARGA_PROPRIA.has(ch);

// 💾 Importar/restaurar uma ficha: os campos sem padrão que a ficha NOVA não traz continuam como estão na ATUAL (senão a carga os apagaria).
export function preservarCamposSemPadrao(nova, atual) {
    const saida = { ...nova };
    Object.keys(atual || {}).forEach((ch) => { if (campoSemPadrao(ch) && saida[ch] === undefined && atual[ch] !== undefined) saida[ch] = JSON.parse(JSON.stringify(atual[ch])); });
    return saida;
}

export const fichaPadrao = {
    donoDaFicha: "", 
    ascensaoBase: 1, poderes: [], inventario: [], ataquesElementais: [], passivas: [], seresSelados: [],
    
    habilidades: [], formas: [], esteticaGrimorio: {},
    
    // 🔥 A CURA DA AMNÉSIA: O Store agora sabe que a Arma Espiritual existe desde o berço!
    armaEspiritual: {
        nome: '', epiteto: '', cantico: '', danoBase: '',
        avatarHumano: '', avatarArma: '',
        passivas: [], runas: [], formas: [], formasVerdadeiras: [],
        // 🔥 Estados da Arma Espiritual (Base / Forma Verdadeira / Fantasma Nobre): passivasVerdadeira/
        // runasVerdadeira e passivasFantasma/runasFantasma são os buffs PRÓPRIOS de cada estado
        // superior (excludentes entre si -- ver getGlobalMultipliers em core/poder.js e Marcados.jsx).
        // acessoVerdadeira nasce liberado (progressão comum) e acessoFantasma nasce travado (ápice,
        // só pra poucos) -- o Mestre/Co-Mestre libera pelo Altar da Relíquia, Capítulo 1.
        passivasVerdadeira: [], runasVerdadeira: [], passivasFantasma: [], runasFantasma: [],
        efeitosEstados: {},
        estadoAtivo: 'base', acessoVerdadeira: true, acessoFantasma: false,
        // 🔒 Acesso à Arma Espiritual/Fantasma Nobre como um todo (core/acessoArmaEspiritual.js): sem ele o
        // jogador nem vê os capítulos dela na Ficha Definitiva. Só o Mestre/Co-Mestre concede.
        acessoArma: false
    },
    
    hierarquia: { poder: false, infinity: false, singularidade: '', ocular: false, poderNome: '', poderDesc: '', infinityNome: '', infinityDesc: '', singularidadeNome: '', singularidadeDesc: '' },
    proficienciaBase: 2, proficiencias: {}, avatar: { base: "" },
    
    bio: { raca: "", racaId: "", classe: "", idade: "", fisico: "", sangue: "", alinhamento: "", afiliacao: "", dinheiro: "", apelido: "", nivel: 0 },
    
    afinidades: { resistencias: [], vulnerabilidades: [], imunidades: [], absorcoes: [] },
    condicoes: [], 
    
    notas: [], // 🔥 CORRIGIDO: As notas agora nascem como um Array vazio e não dão conflito!
    
    posicao: { x: 0, y: 0, z: 0 }, iniciativa: 0,
    acoes: { padrao: { max: 2, atual: 2, extra: 0 }, bonus: { max: 2, atual: 2, extra: 0 }, reacao: { max: 2, atual: 2, extra: 0 } },
    ataqueConfig: { armaStatusUsados: ['forca'], armaEnergiaCombustao: 'mana', armaPercEnergia: 0, criticoNormalMin: 16, criticoNormalMax: 18, criticoFatalMin: 19, criticoFatalMax: 20, vantagens: 0, desvantagens: 0 },
    dano: { base: 0, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, mPotencial: 1.0, reducaoCusto: 0, regeneracao: 0 },
    divisores: { vida: 1, status: 1, mana: 1, aura: 1, chakra: 1, corpo: 1 },
    vida: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0, atual: 100000000 },
    inteligencia: { base: 100000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 },
    sabedoria: { base: 100000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 },
    energiaEsp: { base: 100000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 },
    carisma: { base: 100000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 },
    stamina: { base: 100000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 },
    constituicao: { base: 100000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 },
    forca: { base: 100000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 },
    destreza: { base: 100000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 },
    mana: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0, atual: 100000000 },
    aura: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0, atual: 100000000 },
    chakra: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0, atual: 100000000 },
    corpo: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: "1.0", mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0, atual: 100000000 },
    compendioOverrides: {}, cores: {},
    dominios: { elementais: {}, elementos: {}, mana: {}, chakra: {}, aura: {}, astral: {}, primordiais: {}, marciais: {}, armas: {}, cura: {}, summons: {} },
    
    estetica: {}, labels: {}, pv: { atual: 0 }, pm: { atual: 0 }, multiplicadorVida: 1, multiplicadorMorte: 1, multiplicadorForcaPrestigio: 1, multiplicadorForcaAscensao: 1,

    divisorPoder: 0,
    supressaoPoder: 100, limiteSupressao: 1,
    // 🕶️ Ocultação de Poder (core/percepcaoPoder.js): quanto o personagem esconde o próprio Poder
    // dos outros jogadores (0 a 100). Só vale até o teto da classe/efeitos (Assassino = 100).
    ocultacaoPoder: 0, permissaoOcultacao: 0,
    reducoesDano: [],

    energiaForca: { atual: 0 },

    statusPool: 0,
    statusPoolGasto: 0,
    statusPoolUnidadeV2: true,
    statusPrestigioAplicado: 0,
    statusPoolAlocado: {},

    combate: {
        adaptacaoLigada: false, adaptacaoFracao: 50, adaptacaoFator: 1, adaptacaoSoma: 0, adaptacaoTurnos: 0,
        fadigaTurnos: 0, fadigaPorTurno: 5, fadigaExtra: 0,
        danoAbsorvido: 0, danoTotalRecebido: 0, letalidadeTotalRecebida: 0,
        conversaoAlvo: 10000, conversaoBonus: 1,
        furiaMax: 0,
        leis: [], copias: [],
    }
};

// 🔑 Qual chave da Sexta-Feira vale agora (a própria, a da mesa ou nenhuma). Roda dentro dos setters (Immer).
function recalcularConfigSexta(state) {
    state.sextaFeiraConfig = combinarConfigSexta({ mesa: state.sextaFeiraConfigMesa, pessoal: state.sextaFeiraConfigPessoal, souMestre: state.souMestreReal });
}
export function sanitizarNome(n) { return !n ? '' : String(n).replace(/[.#$\[\]\/]/g, '_').trim(); }
// Teto do feed de combate guardado no store (as entradas mais antigas saem; o histórico completo vive no Firebase).
export const LIMITE_FEED_STORE = 200;
function podarFeedDoStore(state) {
    const excesso = state.feedCombate.length - LIMITE_FEED_STORE;
    if (excesso > 0) { state.feedCombate.splice(0, excesso); state.feedDescartados = (state.feedDescartados || 0) + excesso; }
}
function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

// Leitura do localStorage que nunca lança (armazenamento bloqueado/modo privado restrito).
function lerLocal(chave) {
    try { return localStorage.getItem(chave); } catch (e) { return null; }
}

const storedMesaId = lerLocal('rpg_mesaId') || '';
const celularNaAbertura = telaEhDeCelular(typeof window !== 'undefined' ? window : null);

// 🔥 REGISTROS AKÁSHICOS (Lore da Sexta-Feira): única fonte de verdade no Zustand,
// para que o HUD do Mestre (MapaSextaFeira) e o painel do Oráculo (AIFormContext)
// nunca mais dessincronizem via localStorage/eventos de window.
export const loreCapitulosPresentePadrao = [{ id: 1, titulo: 'Capítulo 1 - Reino de Faku', arcos: [{ id: 11, titulo: 'Arco 1 - O Início', texto: 'A jornada começa...' }], tierList: [] }];
export const loreCapitulosFuturoPadrao = [{ id: 100, titulo: 'Ecos do Futuro - Parte 1', arcos: [{ id: 101, titulo: 'Arco Principal', texto: 'Crônicas do Amanhã...' }], tierList: [] }];

function migrarLoreParaArcos(salvoStr) {
    try {
        if (!salvoStr) return null;
        const parsed = JSON.parse(salvoStr);
        return parsed.map(c => {
            let migrated = { ...c, tierList: c.tierList || [] };
            if (!migrated.arcos) {
                migrated.arcos = [{ id: Date.now() + Math.random(), titulo: 'Arco Principal', texto: c.texto || '' }];
                delete migrated.texto;
            }
            return migrated;
        });
    } catch (e) { return null; }
}

function lerLoreLocal(chave, padrao) {
    const migrado = migrarLoreParaArcos(lerLocal(chave));
    return migrado || padrao;
}
function lerLoreNumeroLocal(chave, padrao) {
    return Number(lerLocal(chave)) || padrao;
}

// 🎭 Modo Jogador: o Mestre/Co-Mestre vê a mesa como um jogador (isMestre efetivo = false) sem perder
// o poder real (souMestreReal) — a escolha fica salva no aparelho.
function lerPastasMapaTecnicasLocal() {
    try {
        const v = JSON.parse(lerLocal('rpgPastasMapaTecnicas'));
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) { return {}; }
}

function getModoJogadorKey(mesaId) { return `rpgModoJogador_${mesaId || 'semMesa'}`; }
function lerModoJogadorLocal(mesaId) {
    return lerLocal(getModoJogadorKey(mesaId)) === 'sim';
}

function getDivisorPoderMesaKey(mesaId) { return `rpg_divisorPoderMesa_${mesaId || 'semMesa'}`; }
function lerDivisorPoderMesaLocal(mesaId) {
    const raw = lerLocal(getDivisorPoderMesaKey(mesaId));
    const val = parseFloat(raw);
    return (!isNaN(val) && val > 0) ? val : 1;
}

// Gancho registrado por services/firebase-sync.js (evita import circular): chamado quando setMeuNome descarta a ficha carregada.
let aoDescartarFicha = null;
export function registrarAoDescartarFicha(fn) { aoDescartarFicha = fn; }

const useStore = create(
    immer((set, get) => ({
        userLogado: null,
        setUserLogado: (nome) => set(state => { state.userLogado = nome; }),

        jogadoresOnline: [],
        setJogadoresOnline: (lista) => set(state => { state.jogadoresOnline = lista; }),

        mesaCriador: '',
        mesaMestres: {},
        setMesaInfo: (criador, mestresMap) => set(state => {
            state.mesaCriador = criador || '';
            state.mesaMestres = mestresMap || {};
        }),

        mesaId: storedMesaId,
        // Falta chegar o cenário DESTA mesa (o do store ainda é o padrão ou o da mesa anterior): quem fecha áreas pela cena ou pela rodada espera.
        esperandoCenario: !!storedMesaId,
        setEsperandoCenario: (v) => set(state => { state.esperandoCenario = !!v; }),
        setMesaId: (id) => set(state => {
            if (id !== state.mesaId) state.esperandoCenario = !!id;
            state.mesaId = id;
            try {
                if (id) localStorage.setItem('rpg_mesaId', id);
                else localStorage.removeItem('rpg_mesaId');
            } catch (e) { /* sem localStorage */ }
            state.divisorPoderMesa = lerDivisorPoderMesaLocal(id);
            // O Modo Jogador vale só na mesa em que foi ligado.
            state.modoJogador = lerModoJogadorLocal(id);
            state.isMestre = state.souMestreReal && !state.modoJogador;
            state.entidadeInspecionada = null;
        }),
        minhaFicha: deepClone(fichaPadrao),
        meuNome: '', isMestre: false, souMestreReal: false, modoJogador: lerModoJogadorLocal(storedMesaId), abaAtiva: celularNaAbertura ? ABA_INICIAL_CELULAR : (lerModoNavegacao() === 'hub' ? ABA_HUB : (lerModoNavegacao() === 'mesa' ? 'aba-mapa' : 'aba-Ficha Def')), modoNavegacao: lerModoNavegacao(),
        // 📱 Tela de celular agora? (hooks/useTelaDeCelular.js acompanha girar o aparelho e mudar o tamanho da janela)
        naTelaDeCelular: celularNaAbertura,
        // 🚶 Modo ausente (core/modoAusente.js): a Sexta avisa no aparelho quando a sua vez chega.
        modoAusente: lerModoAusente(),
        // 🔴 Gravação da mesa rodando (components/ia/GravadorPanel.jsx): { inicio, naFila } ou null — o aviso aparece em qualquer aba.
        gravacaoMesa: null,
        // Pedido para a aba Oráculo abrir numa sub-aba (ex.: 'config' para pôr a chave), vindo da gaveta da Sexta.
        sextaSubAbaPedida: null, larguraGaveta: lerLarguraGaveta(), fichaPaginaPedida: null, secaoMestrePedida: null, combateNaTela: false, personagens: {}, feedCombate: [], feedDescartados: 0,
        efeitosTemp: [], efeitosTempPassivos: [], efeitosTempArsenal: [], efeitosTempPassivosArsenal: [], efeitosTempForma: [], efeitosTempPassivosForma: [],
        // Rascunhos do formulário do Livro dos Poderes (core/rascunhoPoder.js): só em memória, nunca vão ao Firebase.
        rascunhosPoder: {},
        // Pastas ABERTAS do Livro dos Poderes ({ 'categoria::caminho': true }, core/pastas.js > chavePastaAberta): só em memória.
        // Pastas nascem fechadas; isto sobrevive a trocar de aba/página e a remontar o livro.
        pastasAbertasPoder: {},
        // Importador de IA do Livro dos Poderes (core/transcricaoIA.js > chaveImportadorIA): texto colado, prévia e partes que falharam; só em memória.
        importadoresIA: {},
        formaEditandoId: null, poderEditandoId: null, itemEditandoId: null, elemEditandoId: null, personagemParaDeletar: '',
        alvoSelecionado: null, escolhendoCasa: null, ferramentaMapa: null, sextaGavetaAberta: false, telaCheia3D: false, miradoFantasma: null, atorCombate: null, livroEntidadeMapa: null, livroMapaOpcoes: null,
        // ⏱️ Avisos curtos (toasts) sobre Ações/Reações: [{ id, texto, tipo: 'info' | 'alerta' }]; somem sozinhos (components/combate/AvisosAcao.jsx).
        avisosAcao: [],
        // 👁️ Personagem inspecionado na moldura do Mapa: { tipo: 'jogador', id } ou null.
        entidadeInspecionada: null,
        
        ignorarTravaAcerto: false,
        pastasFechadasMapaTecnicas: lerPastasMapaTecnicasLocal(),
        cenario: { ativa: 'default', lista: { default: { nome: 'Cenário Inicial', img: '', escala: 1.5, unidade: 'm' } } },
        divisorPoderMesa: lerDivisorPoderMesaLocal(storedMesaId),

        setMinhaFicha: (ficha) => set((state) => { state.minhaFicha = ficha; }),
        // 🔒 `fichaDono` = de quem é a ficha que está em `minhaFicha` ('' = ficha padrão/em branco, sem dono). Se o nome muda para OUTRO e a ficha
        // carregada era de alguém, ela é descartada (volta à padrão): impede que a ficha de um personagem seja gravada sob o nome de outro
        // (reload com a conta logando por cima, voltar ao lobby, Mestre trocando de personagem).
        fichaDono: '',
        setMeuNome: (nome) => {
            const descarta = !!get().fichaDono && get().fichaDono !== nome;
            set((state) => {
                if (descarta) { state.minhaFicha = deepClone(fichaPadrao); state.fichaDono = ''; }
                state.meuNome = nome;
            });
            // Ficha descartada: cancela o salvamento agendado (debounce) e derruba a confirmação do personagem anterior (registrado por firebase-sync).
            if (descarta && typeof aoDescartarFicha === 'function') { try { aoDescartarFicha(); } catch (e) { /* sem sync */ } }
        },
        // isMestre é o papel EFETIVO da interface: o Mestre/Co-Mestre em Modo Jogador enxerga a mesa como
        // jogador. souMestreReal guarda o papel verdadeiro (vem do Firebase) pra poder voltar.
        setIsMestre: (val) => set((state) => { state.souMestreReal = !!val; state.isMestre = !!val && !state.modoJogador; recalcularConfigSexta(state); }),
        setModoJogador: (val) => set((state) => {
            state.modoJogador = !!val;
            state.isMestre = state.souMestreReal && !val;
            state.entidadeInspecionada = null;
            try { localStorage.setItem(getModoJogadorKey(state.mesaId), val ? 'sim' : 'nao'); } catch (e) { /* sem localStorage */ }
        }),
        setEntidadeInspecionada: (alvo) => set((state) => { state.entidadeInspecionada = alvo || null; }),
        setEfeitosTemp: (efeitos) => set((state) => { state.efeitosTemp = efeitos; }),
        setEfeitosTempPassivos: (efeitos) => set((state) => { state.efeitosTempPassivos = efeitos; }),
        setEfeitosTempArsenal: (efeitos) => set((state) => { state.efeitosTempArsenal = efeitos; }),
        setEfeitosTempPassivosArsenal: (efeitos) => set((state) => { state.efeitosTempPassivosArsenal = efeitos; }),
        setEfeitosTempForma: (efeitos) => set((state) => { state.efeitosTempForma = efeitos; }),
        setEfeitosTempPassivosForma: (efeitos) => set((state) => { state.efeitosTempPassivosForma = efeitos; }),
        setFormaEditandoId: (id) => set((state) => { state.formaEditandoId = id; }),
        setPoderEditandoId: (id) => set((state) => { state.poderEditandoId = id; }),
        setRascunhoPoder: (chave, valor) => set((state) => { if (!state.rascunhosPoder) state.rascunhosPoder = {}; state.rascunhosPoder[chave] = valor; }),
        alternarPastaPoder: (chave) => set((state) => { if (!state.pastasAbertasPoder) state.pastasAbertasPoder = {}; if (state.pastasAbertasPoder[chave]) delete state.pastasAbertasPoder[chave]; else state.pastasAbertasPoder[chave] = true; }),
        definirPastasPoder: (chaves, aberta) => set((state) => { if (!state.pastasAbertasPoder) state.pastasAbertasPoder = {}; (chaves || []).forEach(c => { if (aberta) state.pastasAbertasPoder[c] = true; else delete state.pastasAbertasPoder[c]; }); }),
        setImportadorIA: (chave, valor) => set((state) => { if (!state.importadoresIA) state.importadoresIA = {}; state.importadoresIA[chave] = valor; }),
        limparImportadorIA: (chave) => set((state) => { if (state.importadoresIA) delete state.importadoresIA[chave]; }),
        limparRascunhoPoder: (chave) => set((state) => { if (state.rascunhosPoder) delete state.rascunhosPoder[chave]; }),
        setItemEditandoId: (id) => set((state) => { state.itemEditandoId = id; }),
        setElemEditandoId: (id) => set((state) => { state.elemEditandoId = id; }),
        setIgnorarTravaAcerto: (val) => set((state) => { state.ignorarTravaAcerto = val; }),
        setPastasFechadasMapaTecnicas: (mapa) => set((state) => {
            state.pastasFechadasMapaTecnicas = mapa;
            try { localStorage.setItem('rpgPastasMapaTecnicas', JSON.stringify(mapa)); } catch (e) { /* sem localStorage */ }
        }),
        setPersonagemParaDeletar: (nome) => set((state) => { state.personagemParaDeletar = nome; }),
        // Quando uma tela de Combate que já mostra o Feed ao vivo está aberta (aba Combate ou a página de Combate da Ficha, inclusive no
        // Livro do Mestre), rolar não precisa pular pra aba do Feed: tiraria você de lá. Elas avisam com setCombateNaTela.
        setAbaAtiva: (aba) => set((state) => { if (aba === 'aba-log' && state.combateNaTela) return; state.abaAtiva = aba; }),
        setCombateNaTela: (aberto) => set((state) => { state.combateNaTela = !!aberto; }),
        // Abre a Ficha Definitiva já numa página (e capítulo, se a página tiver); a Ficha consome o pedido ao montar.
        abrirFichaNaPagina: (pagina, capitulo = null) => set((state) => { state.fichaPaginaPedida = { pagina, capitulo }; state.abaAtiva = 'aba-Ficha Def'; }),
        limparFichaPaginaPedida: () => set((state) => { state.fichaPaginaPedida = null; }),
        // Leva o Mestre/Co-Mestre a uma seção da aba Mestre (ex.: 'racas'); a seção abre e rola até ela ao consumir o pedido. Jogador: nada acontece.
        pedirSecaoMestre: (id) => set((state) => { if (!state.isMestre || !id) return; state.secaoMestrePedida = { id: String(id) }; state.abaAtiva = 'aba-mestre'; }),
        limparSecaoMestrePedida: () => set((state) => { state.secaoMestrePedida = null; }),
        // 🧭 Modo de navegação (core/modoNavegacao.js). Sair do hub estando na tela do hub leva pra Ficha (a tela do hub só existe nele).
        setNaTelaDeCelular: (sim) => set((state) => { state.naTelaDeCelular = !!sim; }),
        pedirSubAbaSexta: (id) => set((state) => { state.sextaSubAbaPedida = id || null; }),
        setGravacaoMesa: (valor) => set((state) => { state.gravacaoMesa = valor ? { inicio: Number(valor.inicio) || Date.now(), naFila: Number(valor.naFila) || 0 } : null; }),
        setModoAusente: (ligado) => set((state) => { state.modoAusente = !!ligado; gravarModoAusente(!!ligado); }),
        setModoNavegacao: (modo) => set((state) => {
            if (!salvarModoNavegacao(modo) || modo === state.modoNavegacao) return;
            state.modoNavegacao = modo;
            // 📱 No celular a escolha só vale para a tela grande: quem está no Perfil continua no Perfil.
            if (state.naTelaDeCelular) return;
            // Cada modo começa no lugar que faz sentido: o hub na tela Mesa, o modo Mesa no Mapa.
            if (modo === 'hub') state.abaAtiva = ABA_HUB;
            else if (modo === 'mesa') state.abaAtiva = 'aba-mapa';
            else if (state.abaAtiva === ABA_HUB) state.abaAtiva = 'aba-Ficha Def';
        }),
        setLarguraGaveta: (id) => set((state) => {
            state.larguraGaveta = id;
            try { localStorage.setItem(CHAVE_LARGURA_GAVETA, id); } catch (e) { /* sem localStorage */ }
        }),
        setPersonagens: (personagens) => set((state) => { state.personagens = personagens; }),
        // O feed do store guarda só as últimas LIMITE_FEED_STORE entradas; `feedDescartados` conta as podadas (quem usa a posição no feed como marco,
        // como o Mapa, compara com feedCombate.length + feedDescartados e não perde o fio quando o feed é podado).
        addFeedEntry: (entry) => set((state) => { state.feedCombate.push(entry); podarFeedDoStore(state); }),
        // Entrada que mudou no Firebase (ex.: rolagem privada revelada): troca a que já existe (pela chave) ou acrescenta.
        atualizarFeedEntry: (entry) => set((state) => {
            const i = entry && entry._chave ? state.feedCombate.findIndex(e => e && e._chave === entry._chave) : -1;
            if (i >= 0) state.feedCombate[i] = entry; else { state.feedCombate.push(entry); podarFeedDoStore(state); }
        }),
        adicionarAviso: (texto, tipo = 'info') => set((state) => { state.avisosAcao.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, texto: String(texto || ''), tipo }); if (state.avisosAcao.length > 5) state.avisosAcao.shift(); }),
        removerAviso: (id) => set((state) => { state.avisosAcao = state.avisosAcao.filter(a => a.id !== id); }),
        limparFeedStore: () => set(state => { state.feedCombate = []; state.feedDescartados = 0; }),
        setAlvoSelecionado: (id) => set((state) => { state.alvoSelecionado = id; if (id) state.miradoFantasma = null; }),
        // 📍 O Mestre está escolhendo uma casa no Mapa para um efeito de ilusão: { ilusaoId, rascunho } ou null (core/ilusoes.js, services/ilusoes.js).
        // 🌀 Figura falsa (ilusão) que o jogador "mirou": faz o botão se comportar como o de um alvo real, sem alvo de verdade.
        setMiradoFantasma: (id) => set((state) => { state.miradoFantasma = id || null; }),
        setEscolhendoCasa: (pick) => set((state) => { state.escolhendoCasa = pick || null; }),
        // 🧱💥 Ferramenta de estruturas aberta pelo Mestre no Mapa (components/mapa/FerramentasEstruturas.jsx).
        setFerramentaMapa: (f) => set((state) => { state.ferramentaMapa = f || null; }),
        // 💬 Gaveta da Sexta-Feira (abre em qualquer aba: components/ia/GavetaSextaFeira.jsx).
        setSextaGavetaAberta: (aberta) => set((state) => { state.sextaGavetaAberta = !!aberta; }),
        // 💬 Botão de um aviso da Sexta (hooks/useAvisosSexta.js): abre a conversa e manda o texto por ela. Na aba Oráculo a conversa já está ali.
        sextaPedido: null,
        pedirParaSexta: (texto) => set((state) => {
            if (!texto) return;
            state.sextaPedido = { texto: String(texto), em: Date.now() };
            if (state.abaAtiva !== 'aba-oraculo') state.sextaGavetaAberta = true;
        }),
        limparPedidoSexta: () => set((state) => { state.sextaPedido = null; }),
        setTelaCheia3D: (ativa) => set((state) => { state.telaCheia3D = !!ativa; }),
        // 🎭 Ator de combate do Mestre (core/atorCombate.js): { nome } do NPC em que ele está atuando, ou null.
        setAtorCombate: (ator) => set((state) => { state.atorCombate = ator || null; }),
        // 📖 Ficha (Livro da entidade) aberta pelo Mapa, pelo acesso rápido do Mestre: nome da ficha ou null.
        setLivroEntidadeMapa: (nome) => set((state) => { state.livroEntidadeMapa = nome || null; state.livroMapaOpcoes = null; state.fichaPaginaPedida = null; }),
        // Abre a ficha por cima do Mapa já na aba ('ficha' | 'grimorio') e, na Ficha, na página pedida (1 Ficha, 5 Relicário, 7 Ajustes, 8 Combate).
        abrirLivroNoMapa: (nome, { aba = 'ficha', pagina = null } = {}) => set((state) => {
            state.livroEntidadeMapa = nome || null;
            state.livroMapaOpcoes = nome ? { aba, pagina } : null;
            // Sem página pedida (ou no Grimório) zera o pedido: uma página velha nunca fica esperando o próximo MarcadosPanel.
            state.fichaPaginaPedida = nome && aba === 'ficha' && pagina ? { pagina, capitulo: null } : null;
        }),
        setCenario: (dados) => set((state) => { state.cenario = dados; }),
        // 💨 Registro dos arremessos deste aparelho (Mestre), com os testes secretos (services/arremesso.js).
        registroArremessos: [],
        setRegistroArremessos: (lista) => set((state) => { state.registroArremessos = lista || []; }),

        // ⏭️ CONTROLE DE TURNO FORA DO MAPA (aba Mestre): o MapaFormProvider (sempre montado, ver
        // TabPanel.jsx) publica aqui um resumo leve da ordem de iniciativa da cena que está sendo
        // exibida e registra a própria função avancarTurno — assim o Mestre passa o turno sem
        // trocar de aba, reaproveitando EXATAMENTE a mesma lógica (Ações/Fadiga/Regeneração/Zonas)
        // do botão "Passar Turno" do Mapa, nunca uma cópia.
        resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 },
        setResumoTurnoMapa: (resumo) => set((state) => { state.resumoTurnoMapa = resumo || { ordem: [], turnoAtualIndex: 0 }; }),
        acaoAvancarTurnoMapa: null,
        setAcaoAvancarTurnoMapa: (fn) => set((state) => { state.acaoAvancarTurnoMapa = fn || null; }),
        // 🔀 Mesma ideia, pra arrumar a ordem de turno à mão (arrastar pra dentro/fora/reordenar):
        // { reordenar(chave, indice), adicionar(entidade, indice), remover(entidade) } — ver
        // MapaFormContext.jsx e core/turnos.js.
        acoesOrdemTurnoMapa: null,
        setAcoesOrdemTurnoMapa: (acoes) => set((state) => { state.acoesOrdemTurnoMapa = acoes || null; }),
        // 🤖 O que a Sexta-Feira enxerga e pode fazer no Mapa (core/sextaFeiraAcoes.js): o MapaFormProvider publica a
        // cena exibida com os personagens que ESTA pessoa vê ({ cenaId, cenaNome, escala, hora, clima, tokens }) e
        // ações estáveis ({ marcar({ x, y, z }), definirClima(cenaId, hora, clima) }).
        // 🛠️ Criação que a Sexta-Feira acabou de montar NA MINHA ficha ({ campo, id, em }): o Grimório/Arsenal abre no
        // lugar certo e o item pisca (core/destaqueSexta.js). Some sozinho depois de alguns segundos.
        destaqueSexta: null,
        setDestaqueSexta: (destaque) => set((state) => { state.destaqueSexta = destaque || null; }),
        // ✍️ Rascunho que a Sexta-Feira está escrevendo NA MINHA ficha ({ id, tipo, campo, objeto, versao, em }), antes de
        // montar: aparece no Grimório/Arsenal sendo digitado (core/rascunhoSexta.js). Nada disso é gravado na ficha.
        // `rascunhosSexta`: TODOS os rascunhos abertos (um lote cria vários), na ordem; `rascunhoSexta` é o mais recente
        // (o que guia a navegação). setRascunhoSexta(r) põe/atualiza um (pelo id); null limpa todos.
        rascunhoSexta: null,
        rascunhosSexta: [],
        setRascunhoSexta: (rascunho) => set((state) => {
            if (!rascunho) { state.rascunhoSexta = null; state.rascunhosSexta = []; return; }
            const lista = (state.rascunhosSexta || []).filter(r => r && r.id !== rascunho.id);
            lista.push(rascunho);
            state.rascunhosSexta = lista.slice(-MAX_RASCUNHOS_SEXTA);
            state.rascunhoSexta = rascunho;
        }),
        removerRascunhoSexta: (id) => set((state) => {
            state.rascunhosSexta = (state.rascunhosSexta || []).filter(r => r && r.id !== id);
            // O "mais recente" não passa para o anterior: isso faria a tela pular de volta até ele (ele continua na lista).
            if (state.rascunhoSexta && state.rascunhoSexta.id === id) state.rascunhoSexta = null;
        }),
        // ✅ Botão do rascunho no Grimório/Arsenal ({ id, acao: 'aprovar' | 'descartar', em, rodando? }): o cartão da conversa
        // (AIFormContext, montado na gaveta ou na aba Oráculo) executa e limpa. Só um pedido por vez.
        acaoRascunhoSexta: null,
        setAcaoRascunhoSexta: (acao) => set((state) => { state.acaoRascunhoSexta = acao || null; }),
        // 🖥️ Página do Grimório pedida pela Sexta-Feira ({ pagina, em }): vale por alguns segundos (core/telaSexta.js).
        grimorioPaginaPedida: null,
        pedirPaginaGrimorio: (pagina) => set((state) => { state.grimorioPaginaPedida = { pagina: Number(pagina) || 1, em: Date.now() }; }),
        // 📚 Seção da aba Lore do Mundo pedida pela Sexta-Feira ({ secao, em }: classes, condicoes, registro…), vale por alguns segundos.
        compendioSecaoPedida: null,
        pedirSecaoCompendio: (secao) => set((state) => { state.compendioSecaoPedida = { secao: String(secao || ''), em: Date.now() }; }),
        mapaSexta: null,
        setMapaSexta: (visao) => set((state) => { state.mapaSexta = visao || null; }),
        acoesSextaMapa: null,
        setAcoesSextaMapa: (acoes) => set((state) => { state.acoesSextaMapa = acoes || null; }),
        setDivisorPoderMesa: (valor) => set((state) => {
            const v = (parseFloat(valor) > 0) ? parseFloat(valor) : 1;
            state.divisorPoderMesa = v;
            try { localStorage.setItem(getDivisorPoderMesaKey(state.mesaId), String(v)); } catch (e) { }
        }),
        updateFicha: (callback) => set((state) => { callback(state.minhaFicha); }),

        // 🔥 GRIMÓRIO DA ENTIDADE (visão do Mestre): mesma mutação Immer de updateFicha, mas
        // mirando UMA ENTIDADE ESCOLHIDA (nome) em vez de sempre "eu mesmo". Se o nome é o do
        // próprio jogador logado, cai no caminho de sempre (state.minhaFicha) -- assim, o Mestre
        // editando a PRÓPRIA ficha pelo Grimório continua mantendo minhaFicha em sincronia, igual
        // ao resto do app já espera. Só existe pra permitir que a Ficha Definitiva (Marcados.jsx)
        // e seus painéis sejam reaproveitados ao vivo pelo Mestre sem duplicar toda a lógica de
        // edição -- ver FichaAlvoContext.jsx.
        // Devolve true se a mutação foi aplicada, false se o personagem alvo não existe (quem grava um rascunho só o apaga se gravou).
        updateFichaAlvo: (nome, callback) => {
            let aplicou = false;
            set((state) => {
                if (!nome) return;
                if (sanitizarNome(nome) === sanitizarNome(state.meuNome || '')) {
                    callback(state.minhaFicha);
                    aplicou = true;
                    return;
                }
                if (state.personagens && state.personagens[nome]) {
                    callback(state.personagens[nome]);
                    aplicou = true;
                }
            });
            return aplicou;
        },

        loreCapitulosPresente: lerLoreLocal('rpgSextaFeira_capitulos', loreCapitulosPresentePadrao),
        loreCapituloAtivoId: lerLoreNumeroLocal('rpgSextaFeira_capituloAtivo', 1),
        loreArcoAtivoIdPresente: lerLoreNumeroLocal('rpgSextaFeira_arcoAtivoPresente', 11),
        loreCapitulosFuturo: lerLoreLocal('rpgSextaFeira_capitulosFuturo', loreCapitulosFuturoPadrao),
        loreCapFuturoAtivoId: lerLoreNumeroLocal('rpgSextaFeira_capFuturoAtivo', 100),
        loreArcoAtivoIdFuturo: lerLoreNumeroLocal('rpgSextaFeira_arcoAtivoFuturo', 101),

        setLoreCapitulosPresente: (updater) => set((state) => { state.loreCapitulosPresente = typeof updater === 'function' ? updater(state.loreCapitulosPresente) : updater; }),
        setLoreCapituloAtivoId: (updater) => set((state) => { state.loreCapituloAtivoId = typeof updater === 'function' ? updater(state.loreCapituloAtivoId) : updater; }),
        setLoreArcoAtivoIdPresente: (updater) => set((state) => { state.loreArcoAtivoIdPresente = typeof updater === 'function' ? updater(state.loreArcoAtivoIdPresente) : updater; }),
        setLoreCapitulosFuturo: (updater) => set((state) => { state.loreCapitulosFuturo = typeof updater === 'function' ? updater(state.loreCapitulosFuturo) : updater; }),
        setLoreCapFuturoAtivoId: (updater) => set((state) => { state.loreCapFuturoAtivoId = typeof updater === 'function' ? updater(state.loreCapFuturoAtivoId) : updater; }),
        setLoreArcoAtivoIdFuturo: (updater) => set((state) => { state.loreArcoAtivoIdFuturo = typeof updater === 'function' ? updater(state.loreArcoAtivoIdFuturo) : updater; }),

        // 🤖 SEXTA-FEIRA NA MESA (hooks/useSextaFeiraMesa.js): config cadastrada pelo Mestre
        // (chave do Gemini + modelo) e se os Registros acima vêm do Firebase da mesa
        // (compartilhados: só Mestre/Co-Mestre editam, jogadores leem e não veem o Futuro).
        // sextaFeiraConfig = a que VALE para quem está jogando (core/chavesSexta.js > combinarConfigSexta): a chave própria
        // (só neste navegador) ou a da mesa (do Mestre; jogadores só se ele emprestar). Quem chama a IA lê só esta.
        sextaFeiraConfig: null,
        sextaFeiraConfigMesa: null,
        sextaFeiraConfigPessoal: null,
        // 📨 Recados que a Sexta entregou para mim e ainda não entraram na conversa (core/recadosSexta.js).
        sextaRecados: [],
        setSextaRecados: (lista) => set((state) => { state.sextaRecados = Array.isArray(lista) ? lista : []; }),
        // 🎭 Com qual IA o Mestre quer falar (core/personasIA.js); jogadores sempre falam com a Sexta-Feira.
        personaIAEscolhida: lerPersonaEscolhida(),
        setPersonaIAEscolhida: (id) => set((state) => { state.personaIAEscolhida = gravarPersonaEscolhida(id); }),
        registrosCompartilhados: false,
        // Fatos que o Mestre mandou a Sexta-Feira lembrar ({ [id]: { texto, soMestre, autor, em } }).
        sextaFeiraMemoria: {},
        setSextaFeiraMemoria: (memoria) => set((state) => { state.sextaFeiraMemoria = memoria || {}; }),
        // Criações pedidas por jogadores esperando o Mestre ({ [id]: pedido }) e decisões recentes.
        sextaFeiraPendentes: {},
        setSextaFeiraPendentes: (pendentes) => set((state) => { state.sextaFeiraPendentes = pendentes || {}; }),
        sextaFeiraDecisoes: {},
        setSextaFeiraDecisoes: (decisoes) => set((state) => { state.sextaFeiraDecisoes = decisoes || {}; }),
        // A config da MESA (Firebase). A que vale é recalculada junto.
        setSextaFeiraConfig: (config) => set((state) => { state.sextaFeiraConfigMesa = config || null; recalcularConfigSexta(state); }),
        // A chave própria de quem está jogando (localStorage, core/chavesSexta.js).
        setSextaFeiraConfigPessoal: (config) => set((state) => { state.sextaFeiraConfigPessoal = config || null; recalcularConfigSexta(state); }),
        setRegistrosCompartilhados: (val) => set((state) => { state.registrosCompartilhados = !!val; }),
        // Aplica os Registros vindos do Firebase e corrige capítulo/arco ativos que não existam mais.
        aplicarRegistrosRemotos: ({ presente, futuro }) => set((state) => {
            state.loreCapitulosPresente = presente;
            state.loreCapitulosFuturo = futuro;
            const capP = presente.find(c => c.id === state.loreCapituloAtivoId) || presente[0];
            if (capP) {
                state.loreCapituloAtivoId = capP.id;
                if (!capP.arcos.some(a => a.id === state.loreArcoAtivoIdPresente) && capP.arcos[0]) state.loreArcoAtivoIdPresente = capP.arcos[0].id;
            }
            const capF = futuro.find(c => c.id === state.loreCapFuturoAtivoId) || futuro[0];
            if (capF) {
                state.loreCapFuturoAtivoId = capF.id;
                if (!capF.arcos.some(a => a.id === state.loreArcoAtivoIdFuturo) && capF.arcos[0]) state.loreArcoAtivoIdFuturo = capF.arcos[0].id;
            }
        }),

        // 🔥 PONTE DEFINITIVA: o HUD (MapaSextaFeira) chama esta ação diretamente — sem
        // localStorage, sem CustomEvent — e o Oráculo (AIFormContext) já está no mesmo
        // store, então a <textarea> dos Registros Akáshicos reage instantaneamente.
        injetarFalaNoArcoAtivo: (linhaFormatada) => set((state) => {
            const capId = state.loreCapituloAtivoId;
            const arcId = state.loreArcoAtivoIdPresente;
            const cap = state.loreCapitulosPresente.find(c => c.id === capId);
            const arco = cap?.arcos?.find(a => a.id === arcId);
            if (!arco) return;
            const sep = arco.texto && arco.texto.trim() ? '\n' : '';
            arco.texto = arco.texto + sep + linhaFormatada;
        }),

        // `dono` = o nome do personagem DONO dos dados (quem foi lido); sem ele, vale o nome ativo no momento (compatível com quem não passa).
        carregarDadosFicha: (dados, dono) => set((state) => {
            if (!dados) return;
            const donoDaCarga = dono || state.meuNome;
            // Ficha de OUTRO personagem por cima da que está em memória (sem passar pelo setMeuNome, que limparia tudo).
            const outroDono = !!donoDaCarga && !!state.fichaDono && donoDaCarga !== state.fichaDono;
            if (donoDaCarga) state.fichaDono = donoDaCarga; // a ficha em memória passa a ser DESTE nome (ver setMeuNome)
            const chaves = Object.keys(fichaPadrao);
            
            if (dados.donoDaFicha !== undefined) state.minhaFicha.donoDaFicha = dados.donoDaFicha;
            
            if (dados.ascensaoBase !== undefined) state.minhaFicha.ascensaoBase = parseInt(dados.ascensaoBase) || 1;
            if (dados.iniciativa !== undefined) state.minhaFicha.iniciativa = parseInt(dados.iniciativa) || 0;
            if (dados.proficienciaBase !== undefined) state.minhaFicha.proficienciaBase = parseInt(dados.proficienciaBase) || 0;
            if (dados.proficiencias !== undefined) state.minhaFicha.proficiencias = dados.proficiencias || {};
            // 🎓 Proficiência por energia (opcional, core/proficienciaEnergia.js): só entra se vier com algum valor válido.
            if (dados.proficienciaPorEnergia !== undefined) {
                const profEnergia = normalizarProficienciaPorEnergia(dados.proficienciaPorEnergia);
                if (Object.keys(profEnergia).length > 0) state.minhaFicha.proficienciaPorEnergia = profEnergia; else delete state.minhaFicha.proficienciaPorEnergia;
            }
            if (dados.divisores) state.minhaFicha.divisores = Object.assign({}, fichaPadrao.divisores, dados.divisores);
            if (dados.statusPoolAlocado) state.minhaFicha.statusPoolAlocado = Object.assign({}, fichaPadrao.statusPoolAlocado, dados.statusPoolAlocado);
            // Sem `combate`: do mesmo personagem, fica o que está em memória (carga parcial não zera); de OUTRO personagem, volta ao
            // padrão (nunca herda usos gastos, recargas e contadores de quem estava carregado antes).
            if (dados.combate) state.minhaFicha.combate = Object.assign({}, fichaPadrao.combate, dados.combate);
            else if (outroDono) state.minhaFicha.combate = deepClone(fichaPadrao.combate);
            if (dados.ataqueConfig) state.minhaFicha.ataqueConfig = Object.assign({}, fichaPadrao.ataqueConfig, dados.ataqueConfig);
            if (dados.avatar) state.minhaFicha.avatar = Object.assign({}, fichaPadrao.avatar, dados.avatar);
            else state.minhaFicha.avatar = { base: "" };
            if (dados.bio) state.minhaFicha.bio = Object.assign({}, fichaPadrao.bio, dados.bio);
            
            if (dados.afinidades) state.minhaFicha.afinidades = Object.assign({}, fichaPadrao.afinidades, dados.afinidades);
            if (dados.condicoes) state.minhaFicha.condicoes = dados.condicoes || [];
            // ⏳ Duração dos estados em turnos (core/duracaoEstados.js): sem ela o estado é permanente.
            if (dados.duracaoEstados && typeof dados.duracaoEstados === 'object') state.minhaFicha.duracaoEstados = { ...dados.duracaoEstados }; else delete state.minhaFicha.duracaoEstados;

            if (dados.estetica) state.minhaFicha.estetica = Object.assign({}, fichaPadrao.estetica, dados.estetica);
            if (dados.labels) state.minhaFicha.labels = Object.assign({}, fichaPadrao.labels, dados.labels);
            if (dados.pv) state.minhaFicha.pv = Object.assign({}, fichaPadrao.pv, dados.pv);
            if (dados.pm) state.minhaFicha.pm = Object.assign({}, fichaPadrao.pm, dados.pm);
            if (dados.multiplicadorVida !== undefined) state.minhaFicha.multiplicadorVida = parseFloat(dados.multiplicadorVida) || 1;
            if (dados.multiplicadorMorte !== undefined) state.minhaFicha.multiplicadorMorte = parseFloat(dados.multiplicadorMorte) || 1;
            if (dados.multiplicadorForcaPrestigio !== undefined) state.minhaFicha.multiplicadorForcaPrestigio = parseFloat(dados.multiplicadorForcaPrestigio) || 1;
            if (dados.multiplicadorForcaAscensao !== undefined) state.minhaFicha.multiplicadorForcaAscensao = parseFloat(dados.multiplicadorForcaAscensao) || 1;

            // 🎨 Formato antigo do Grimório (papel/tinta/fonte/textura) é migrado para { corDestaque }; as chaves novas { corDestaque, corTexto, corFundo } são validadas; o resto é ignorado.
            state.minhaFicha.esteticaGrimorio = migrarEsteticaGrimorio(dados.esteticaGrimorio);
            state.minhaFicha.habilidades = dados.habilidades || [];
            state.minhaFicha.formas = dados.formas || [];

            // 🔥 A MEMÓRIA DA ARMA ESPIRITUAL E NOTAS FOI RESTAURADA 🔥
            if (dados.armaEspiritual) {
                // Cópia rasa: `dados` pode vir congelado (snapshot da store), então nunca é mutado.
                const armaCarregada = { ...dados.armaEspiritual };
                // Ficha antiga (sem a flag de acesso): quem já tinha Arma montada mantém o acesso, quem não, não.
                if (typeof armaCarregada.acessoArma !== 'boolean') armaCarregada.acessoArma = temAcessoArmaEspiritual(dados);
                state.minhaFicha.armaEspiritual = armaCarregada;
            } else {
                state.minhaFicha.armaEspiritual = deepClone(fichaPadrao.armaEspiritual);
            }

            // 🔥 Migração Segura: Se "notas" era um objeto antigo, transformamos num Diário (Array)
            if (dados.notas) {
                if (Array.isArray(dados.notas)) {
                    state.minhaFicha.notas = dados.notas;
                } else if (typeof dados.notas === 'object') {
                    state.minhaFicha.notas = [];
                    if (dados.notas.base) state.minhaFicha.notas.push({ id: Date.now(), titulo: "Notas Base", texto: dados.notas.base });
                    if (dados.notas.geral) state.minhaFicha.notas.push({ id: Date.now()+1, titulo: "Geral", texto: dados.notas.geral });
                    if (dados.notas.abs) state.minhaFicha.notas.push({ id: Date.now()+2, titulo: "Absoluto", texto: dados.notas.abs });
                }
            } else {
                state.minhaFicha.notas = [];
            }

            if (dados.posicao) state.minhaFicha.posicao = Object.assign({}, fichaPadrao.posicao, dados.posicao);
            state.minhaFicha.inventario = dados.inventario || [];
            
            // 🧬 Zenkai (e modelos de Habilidade de Raça) em 'habilidade' passam a 'habilidadeRaca', já com exceção concedida (core/racas.js).
            state.minhaFicha.poderes = migrarHabilidadesDeRaca([...(dados.poderes || []), ...migrarPassivasParaPoderes(dados.passivas)]).poderes;
            // 🌳 Habilidades de dentro dos Poderes viram itens da lista (core/migrarHabilidadesDoPoder.js). Numa cópia: os objetos
            // vieram do servidor e não podem ser mexidos (quem carregou ainda os lê para decidir se grava a migração).
            if (temHabilidadesAntigas(state.minhaFicha)) {
                const copia = JSON.parse(JSON.stringify({ poderes: state.minhaFicha.poderes, combate: state.minhaFicha.combate || {} }));
                migrarHabilidadesDosPoderes(copia);
                state.minhaFicha.poderes = copia.poderes;
                state.minhaFicha.combate = copia.combate;
            }
            state.minhaFicha.ataquesElementais = dados.ataquesElementais || [];
            state.minhaFicha.passivas = [];
            state.minhaFicha.seresSelados = dados.seresSelados || []; 
            if (dados.hierarquia != null) state.minhaFicha.hierarquia = Object.assign({}, fichaPadrao.hierarquia, dados.hierarquia);
            if (dados.cores !== undefined) state.minhaFicha.cores = Object.assign({}, fichaPadrao.cores, dados.cores || {});
            
            if (dados.dominios) {
                state.minhaFicha.dominios = deepClone(fichaPadrao.dominios);
                // 🩹 Domínio salvo com "/" no nome voltou aninhado do Firebase: vira um Domínio só de novo.
                Object.assign(state.minhaFicha.dominios, consertarDominiosAninhados(dados.dominios).dominios);
            } else {
                state.minhaFicha.dominios = deepClone(fichaPadrao.dominios);
            }

            if (dados.acoes) {
                state.minhaFicha.acoes = {
                    padrao: Object.assign({}, fichaPadrao.acoes.padrao, dados.acoes.padrao),
                    bonus: Object.assign({}, fichaPadrao.acoes.bonus, dados.acoes.bonus),
                    reacao: Object.assign({}, fichaPadrao.acoes.reacao, dados.acoes.reacao)
                };
            } else { state.minhaFicha.acoes = JSON.parse(JSON.stringify(fichaPadrao.acoes)); }

            for (let i = 0; i < chaves.length; i++) {
                const ch = chaves[i];
                // 🔥 PROTEÇÃO ABSOLUTA: A 'armaEspiritual' não pode entrar neste Loop genérico!
                if (dados[ch] !== undefined && ch !== 'armaEspiritual' && ch !== 'esteticaGrimorio' && ch !== 'habilidades' && ch !== 'formas' && ch !== 'donoDaFicha' && ch !== 'ascensaoBase' && ch !== 'poderes' && ch !== 'divisores' && ch !== 'inventario' && ch !== 'ataquesElementais' && ch !== 'ataqueConfig' && ch !== 'avatar' && ch !== 'bio' && ch !== 'afinidades' && ch !== 'condicoes' && ch !== 'notas' && ch !== 'passivas' && ch !== 'seresSelados' && ch !== 'posicao' && ch !== 'iniciativa' && ch !== 'acoes' && ch !== 'proficienciaBase' && ch !== 'proficiencias' && ch !== 'cores' && ch !== 'hierarquia' && ch !== 'dominios' && ch !== 'estetica' && ch !== 'labels' && ch !== 'pv' && ch !== 'pm' && ch !== 'multiplicadorVida' && ch !== 'multiplicadorMorte' && ch !== 'multiplicadorForcaPrestigio' && ch !== 'multiplicadorForcaAscensao' && ch !== 'statusPoolAlocado' && ch !== 'combate') {
                    if (typeof fichaPadrao[ch] === 'object' && !Array.isArray(fichaPadrao[ch])) {
                        state.minhaFicha[ch] = Object.assign({}, fichaPadrao[ch], dados[ch]);
                        const numF = ['base', 'mBase', 'mGeral', 'mFormas', 'mAbsoluto', 'reducaoCusto', 'regeneracao', 'atual'];
                        for (let j = 0; j < numF.length; j++) { if (state.minhaFicha[ch][numF[j]] == null || isNaN(state.minhaFicha[ch][numF[j]])) { state.minhaFicha[ch][numF[j]] = fichaPadrao[ch][numF[j]]; } }
                    } else { state.minhaFicha[ch] = dados[ch]; }
                }
            }

            // 🧷 Campos que NÃO estão na ficha padrão (escudos, buffs, ganhos, raça, posições, Vida de Combate...) são copiados como vieram:
            // se ficassem de fora, o próximo salvamento mandaria `null` e APAGARIA o campo no servidor. O que a ficha anterior tinha e esta
            // não tem sai, para nada vazar de um personagem para outro.
            Object.keys(state.minhaFicha).forEach((ch) => { if (campoSemPadrao(ch) && dados[ch] === undefined) delete state.minhaFicha[ch]; });
            Object.keys(dados).forEach((ch) => { if (campoSemPadrao(ch) && dados[ch] !== undefined) state.minhaFicha[ch] = deepClone(dados[ch]); });

            if (!dados.statusPoolUnidadeV2 && dados.statusPoolGasto === undefined) {
                const poolAntigo = parseFloat(dados.statusPool) || 0;
                if (poolAntigo !== 0) {
                    const divStatus = parseFloat((dados.divisores || fichaPadrao.divisores).status) || 1;
                    state.minhaFicha.statusPool = Math.floor((poolAntigo * divStatus) / 1000);
                }
                state.minhaFicha.statusPoolUnidadeV2 = true;
            } else if (!dados.statusPoolUnidadeV2) {
                state.minhaFicha.statusPoolUnidadeV2 = true;
            }

            if (dados.statusPrestigioAplicado === undefined) {
                state.minhaFicha.statusPrestigioAplicado = Math.floor(((parseFloat(state.minhaFicha.statusPool) || 0) + (parseFloat(state.minhaFicha.statusPoolGasto) || 0)) / 8);
            }
        }),

        importarDaAbaStatus: (textoBruto) => set((state) => {
            const extrairNumero = (regex) => {
                const match = textoBruto.match(regex);
                return match ? parseInt(match[1].replace(/\D/g, ''), 10) : null;
            };

            const mapaAtributos = {
                'Força': 'forca',
                'Destreza': 'destreza',
                'Stamina': 'stamina',
                'Constituição': 'constituicao',
                'Energia Espiritual': 'energiaEsp',
                'Presença': 'carisma',
                'Sabedoria': 'sabedoria',
                'Poder mágico': 'inteligencia'
            };

            ['Vida', 'Mana', 'Aura', 'Chakra', 'Corpo'].forEach(campo => {
                const regex = new RegExp(`${campo}:\\s*([\\d\\.]+)`, 'i');
                const valor = extrairNumero(regex);
                if (valor !== null) {
                    const key = campo.toLowerCase();
                    if (!state.minhaFicha[key]) state.minhaFicha[key] = {};
                    state.minhaFicha[key].base = valor;
                    state.minhaFicha[key].atual = valor;
                }
            });

            Object.entries(mapaAtributos).forEach(([textoDoc, chaveStore]) => {
                const regex = new RegExp(`${textoDoc}\\s*=\\s*\\(\\+?([\\d\\.]+)\\)`, 'i');
                const valor = extrairNumero(regex);
                if (valor !== null) {
                    if (!state.minhaFicha[chaveStore]) state.minhaFicha[chaveStore] = {};
                    state.minhaFicha[chaveStore].base = valor;
                }
            });

            console.log("✅ Importação de Status concluída com sucesso!");
        }),

        resetFicha: () => set((state) => { state.minhaFicha = deepClone(fichaPadrao); state.fichaDono = ''; state.rascunhoSexta = null; state.rascunhosSexta = []; state.destaqueSexta = null; }),
    }))
);
export default useStore;