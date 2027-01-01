import { TIPOS_ACAO_TECNICA } from '../../core/acoesTecnica';
import { ehDestaque, rolarAteODestaque } from '../../core/destaqueSexta';
import RascunhoSexta from '../ia/RascunhoSexta';
import DescricoesAtaqueEditor from '../shared/DescricoesAtaqueEditor';
import TiposDanoEditor from '../shared/TiposDanoEditor';
import DadoPorAlvoEditor from '../shared/DadoPorAlvoEditor';
import SeBloqueadoEditor from '../shared/SeBloqueadoEditor';
import DadoPorCustoEditor from '../shared/DadoPorCustoEditor';
import BloqueioDepoisEditor from '../shared/BloqueioDepoisEditor';
import TesteAtivarEditor from '../shared/TesteAtivarEditor';
import { descreverTesteAtivar } from '../../core/testeAtivar';
import { descreverBloqueioDepois } from '../../core/bloqueioDepois';
import GenjutsuEditor from '../shared/GenjutsuEditor';
import HabilidadesDoPoder from './HabilidadesDoPoder';
import { UsoDiretoUsar, UsoDiretoEditor } from './UsoDireto';
import ExpansaoDominioEditor from './ExpansaoDominioEditor';
import DominioSimplesEditor from './DominioSimplesEditor';
import AuraTurnoEditor from './AuraTurnoEditor';
import GrupoExclusivoEditor from './GrupoExclusivoEditor';
import InstintoEditor from './InstintoEditor';
import { FusaoPainel, FusaoNoCartao } from './FusaoPoder';
import TreinosPainel from './TreinosPainel';
import { nomeDoInstinto, normalizarTipoInstinto } from '../../core/nervos';
import { normalizarGrupoExclusivo } from '../../core/grupoExclusivo';
import { descreverAura } from '../../core/auraTurno';
import EstadosGolpeEditor from '../shared/EstadosGolpeEditor';
import AoAcertarEditor from '../shared/AoAcertarEditor';
import SuporteEditor from '../shared/SuporteEditor';
import React, { useState, useId, useMemo, useRef, useEffect } from 'react';
import { usePoderesForm, SINGULAR } from './PoderesFormContext';
import FichaTecnica from '../shared/FichaTecnica';
import FormularioRecolhivel from '../shared/FormularioRecolhivel';
import { blocosDoPoder, etiquetasDeEstados } from '../../core/fichaTecnica';
import { CATEGORIAS_PODER, categoriasVisiveisNaFicha, categoriasNaoLiberadas, idCategoriaPoder, usaMaestriaRequerida, textoGrauSingularidade, DICA_LIBERAR_CATEGORIAS } from '../../core/categoriasPoder';
import { SECOES_FORM, resumirSecoes, rascunhoTemConteudo } from '../../core/rascunhoPoder';
import { ATRIBUTOS_AGRUPADOS, PROPRIEDADE_OPTIONS, GRUPO_AMPLIFICAR, GRUPO_REACOES, GRUPO_IDENTIFICACAO, GRUPO_DOMINIO_ELEMENTAL, GRUPO_ELEMENTO_NO_CORPO, getPropriedadesDoAtributo, ajustarPropriedade, rotuloPropriedade } from '../../core/efeitos-constants';
import { percentualDeCura, textoCuraPercentual } from '../../core/curaPercentual';
import { viraPoderDireto } from '../../core/multiplicadorComoPoder';
import FormasEditor from '../shared/FormasEditor';
import ValorDoEfeito from '../shared/ValorDoEfeito';
import BotaoCatalogoRacas from '../shared/BotaoCatalogoRacas';
import EstagioControle from './EstagioControle';
import { ContadoresDoPoderEditor, ContadoresNoCartao } from './ContadoresDoPoder';
import EstagiosMarcosEditor from './EstagiosMarcosEditor';
import { escalarEfeitosPorEstagio, previaEstagios, getMaximoEstagio, normalizarEstagios } from '../../core/estagios';
import { normalizarEscopoDoCusto } from '../../core/reducaoCustoEscopo';
import { ATRIBUTOS_AMPLIFICAR, normalizarEscopoAmplificar } from '../../core/amplificar';
import { AlcaArrastarPoder, AlvoSoltarPoder, MoverPoderGerenciar } from './MoverPoder';
import { construirArvorePastas, segmentosPasta, chavePastaAberta, NOME_SEM_PASTA } from '../../core/pastas';
import { rotuloComPolaridade } from '../../core/polaridade';
import { montarPromptImportacao, prepararImportacao } from '../../core/importadorIA';
import ImportadorPrevia from './ImportadorPrevia';
import ModelosPoderAssistente from './ModelosPoderAssistente';
import { descreverOrigem } from '../../core/modelosPoder';
import LerTextoComIA, { AvisoPartesFalhas } from './LerTextoComIA';
import useStore from '../../stores/useStore';
import { MODELO_GEMINI_PADRAO } from '../../core/sextaFeira';
import { dividirEmPartes, textoProgresso, chaveImportadorIA, MENSAGEM_SEM_CHAVE } from '../../core/transcricaoIA';
import { transcreverEmPartes } from '../../services/transcricaoIA';
import LerDeImagemIA from '../shared/LerDeImagemIA';
import { TEXTO_DAS_IMAGENS } from '../../core/imagemIA';
import CondicaoDoEfeito from '../shared/CondicaoDoEfeito';
import { normalizarEscopo } from '../../core/efeitosCondicionais';
import { textoContraDoEfeito } from '../../core/alvoDano';
import EscalaContadorEfeito from '../shared/EscalaContadorEfeito';
import { descreverUsos } from '../../core/usosPoder';
import { TIPOS_ESCUDO } from '../../core/escudos';
import { ENERGIAS_CUSTO, LIMITE_CUSTOS_POR_TURNO, descreverCustoPorTurno } from '../../core/custoPorTurno';
import { descreverRecarga } from '../../core/recargaPoder';
import { descreverReutilizacao } from '../../core/reutilizacao';
import { followUpsDaFicha } from '../../core/combos';
import EnsinarBotao from '../shared/EnsinarBotao';
import GatilhosEditor from './GatilhosEditor';
import ConstrutorProgressao from './ConstrutorProgressao';
import { descreverGatilho, gatilhosDoCartao } from '../../core/gatilhos';
import { resumirEfeitoParaCartao } from '../../core/efeitoResumo';
import EnsinamentosRecebidos from '../shared/EnsinamentosRecebidos';
import RacasAcessoCampo from './RacasAcessoCampo';
import DisponiveisBiblioteca from './DisponiveisBiblioteca';
import PublicarNaBiblioteca from './PublicarNaBiblioteca';
import { disponiveisParaJogador } from '../../core/bibliotecaRacial';
import { ResumoDominioRacial, DominioHabilidadeRaca, DnaDoPoder } from './RacaPoderControles';
import { ehHabilidadeDeRaca, poderRacaIncompativel, SELO_RACA_INCOMPATIVEL, racasComAcessoTexto, contarRacasComAcesso } from '../../core/racas';
import { contextoDoViewer, habilidadeRevelaRaca, poderBloqueadoVisivel, nomesRacasOcultas, habilidadeComRacaOcultaDoJogador, AVISO_RACA_OCULTA_MESTRE } from '../../core/racasVisibilidade';
import ArremessoTecnicaCampos from '../shared/ArremessoTecnicaCampos';
import OrigemRequisitosCampos from '../shared/OrigemRequisitosCampos';
import RequisitosNoCartao from '../shared/RequisitosNoCartao';
import MarcasEditor from '../shared/MarcasEditor';
import SemDefesaCampos from '../shared/SemDefesaCampos';
import { itemAnulado } from '../../core/anulacao';
import { ABAS_CARTAO, ABA_CARTAO_PADRAO, arvoreDoGrimorio, caminhoAteOItem, resumoDaFilha } from '../../core/grimorioCartao';
import { USOS_HABILIDADE, normalizarUsoHabilidade } from '../../core/usoHabilidade';
import { VERTENTES } from '../../core/vertentes';
import ModoLogia from '../combate/ModoLogia';

const LIMITE_PREVIA_ESTAGIOS = 12;
const fmtNumero = (v) => (typeof v === 'number' ? (Math.round(v * 10000) / 10000).toLocaleString('pt-BR') : v);
// Ao trocar o atributo, o escopo fica se ainda servir. Na Redução de Custo o escopo é o elemento das técnicas (core/reducaoCustoEscopo.js)
// e não depende do atributo (mana, aura...): trocar de energia não pode apagá-lo e virar uma redução para tudo.
const escopoSobrevive = (escopo, atributo, propriedade) => {
    if (ATRIBUTOS_AMPLIFICAR.includes(String(atributo || '').toLowerCase())) return !!normalizarEscopoAmplificar(escopo);
    return String(propriedade || '').toLowerCase() === 'reducaocusto'
        ? normalizarEscopoDoCusto(escopo) !== null
        : normalizarEscopo(escopo, atributo) !== null;
};

// Texto da condição e do escopo de um efeito na lista (vazio se não tiver nenhum).
const textoCondicaoEfeito = (e) => [e.quando ? ` · quando: ${e.quando.replace(':', ' ')}` : '', e.escopo ? (textoContraDoEfeito(e) || ` · vale em: ${e.escopo.replace(':', ' ')}`) : '', e.escalaContador ? ` · escala: ${e.escalaContador.fator > 0 ? '+' : ''}${e.escalaContador.fator} por ponto do contador` : '', e.valeParaAliados ? ' · vale para aliados em campo' : '', e.valeParaInimigos ? ' · penalidade para os inimigos em campo' : '', e.escalaMovimento ? ` · escala: ${e.escalaMovimento.fator > 0 ? '+' : ''}${e.escalaMovimento.fator} por quadrado percorrido (teto ${e.escalaMovimento.max})` : '', e.escalaAliados ? ` · escala: ${e.escalaAliados.fator > 0 ? '+' : ''}${e.escalaAliados.fator} por aliado em campo${e.escalaAliados.filtro ? ` (${e.escalaAliados.filtro})` : ''}` : ''].join('');
const textoEfeito = (e) => `${(e.atributo || '').replace(/_/g, ' ').toUpperCase()} ${(e.propriedade || '').toUpperCase()} ${fmtNumero(e.valor)}${e.fixo ? ' (fixo)' : ''}`;

// 🔎 Tabela "estágio a estágio" no editor, com a config ainda em rascunho (core/estagios.js >
// previaEstagios) — mostra exatamente o que cada estágio dá antes de gravar.
function PreviaEstagios({ efeitosBase, estagiosEditor }) {
    const linhas = previaEstagios(efeitosBase, estagiosEditor, LIMITE_PREVIA_ESTAGIOS);
    const max = getMaximoEstagio({ estagios: normalizarEstagios(estagiosEditor) });
    return (
        <div className="estagios-previa">
            <div className="estagios-marcos-titulo">🔎 Prévia estágio a estágio</div>
            {linhas.map(l => (
                <div key={l.estagio} className={`estagios-previa-linha${l.marco ? ' marco' : ''}`}>
                    <span className="estagios-previa-nome">{l.marco ? '✦ ' : ''}{l.nome}</span>
                    <span className="estagios-previa-efeitos">{l.efeitos.length ? l.efeitos.map(textoEfeito).join(' · ') : 'sem efeitos ativos'}</span>
                    <span className="estagios-previa-fadiga">😮‍💨 {fmtNumero(l.fadiga)}%/turno</span>
                </div>
            ))}
            {max > LIMITE_PREVIA_ESTAGIOS && (
                <div className="estagios-previa-mais">… {max === Infinity ? 'e continua sem limite' : `até o ${max}º`}</div>
            )}
        </div>
    );
}

const FALLBACK = <div style={{ opacity: 0.5, padding: 10 }}>Poderes provider não encontrado</div>;

// 🔥 Só nesta aba (Habilidades/Formas/Poderes do Grimório): "PODER (Direto)" multiplica o Poder do
// Scouter diretamente, sem passar por nenhum Status/Energia/Vida — não existe em ArsenalPanel/
// FormasEditor porque só o Grimório (ficha.poderes) é lido por getPoderDiretoMultiplier (Marcados.jsx).
//
// ⚡ Multiplicador (mbase/mgeral/mformas/mabs/munico) de Status, Vida ou Energia num Poder não multiplica mais o Status:
// vale como Poder direto do mesmo tipo (core/multiplicadorComoPoder.js); a lista de efeitos avisa isso.
//
// ⚖️ O alvo DANO fica de fora daqui: os Multiplicadores de Dano não multiplicam mais o dano (só o
// Poder Calculado), e o Grimório só mexe no Poder pelo PODER (Direto) — um efeito de DANO aqui
// não teria efeito nenhum. Efeitos antigos com DANO continuam salvos, só não aparecem pra escolha.
const ATRIBUTOS_PODERES = [
    ...ATRIBUTOS_AGRUPADOS.map(g => ({ ...g, options: g.options.filter(o => o !== 'dano') })).filter(g => g.options.length > 0),
    GRUPO_DOMINIO_ELEMENTAL,
    GRUPO_ELEMENTO_NO_CORPO,
    { label: '⚡ POTÊNCIA DO SCOUTER', options: ['poder_direto'] },
    GRUPO_AMPLIFICAR,
    GRUPO_REACOES,
    GRUPO_IDENTIFICACAO
];

// Exportada pra reuso no seletor "Elemento do Dano" do Dano Rápido do Mestre (ver
// MapaFerramentasMestre.jsx > MapaMestreDanoRapido) — mesma grafia usada nas Técnicas Elementais
// aqui, essencial pra bater com o nome do Domínio treinado na Hierarquia (página 3 da Ficha).
export const ELEMENTOS_OPCOES = [
    { label: 'Elementos Básicos', opcoes: ['Fogo', 'Agua', 'Raio', 'Terra', 'Vento'] },
    { label: 'Básicos Verdadeiros', opcoes: ['Fogo Verdadeiro', 'Agua Verdadeira', 'Raio Verdadeiro', 'Terra Verdadeira', 'Vento Verdadeiro'] },
    { label: 'Elementos Avançados', opcoes: ['Solar', 'Energia', 'Gelo', 'Vacuo', 'Natureza'] },
    { label: 'Avançados Verdadeiros', opcoes: ['Solar Verdadeiro', 'Energia Verdadeira', 'Gelo Verdadeiro', 'Vacuo Verdadeiro', 'Natureza Verdadeira'] },
    { label: 'Elementos Primordiais', opcoes: ['Luz', 'Trevas', 'Ether', 'Celestial', 'Infernal', 'Caos', 'Criacao', 'Destruicao', 'Cosmos'] },
    { label: 'Elementos Astrais', opcoes: ['Vida', 'Morte', 'Vazio'] },
    { label: 'Kekkei Genkai / Touta', opcoes: ['Elemento Madeira', 'Elemento Mineral', 'Elemento Cinzas', 'Elemento Igneo', 'Elemento Lava', 'Elemento Vapor', 'Elemento Nevoa', 'Elemento Tempestade', 'Elemento Areia', 'Elemento Tufao', 'Elemento Velocidade', 'Elemento Poeira', 'Elemento Calor', 'Elemento Cal', 'Elemento Carbono', 'Elemento Veneno', 'Elemento Magnetismo', 'Elemento Som'] },
    { label: 'Magias Ancestrais', opcoes: ['Truques Ancestrais', 'Magia de Sangue', 'Magia de Osso', 'Magia Draconica', 'Magia de Borracha', 'Magia de Espelho', 'Magia de Sal', 'Magia de Alma', 'Magia de Tremor', 'Magia de Gravidade', 'Magia de Tempo', 'Magia de Equipamento', 'Magia de Explosao', 'Magia Espacial', 'Magia de Metamorfose'] },
    { label: 'Magias Arcanas/Negras', opcoes: ['Truques Arcanos/Negros', 'Magias Arcanas/Negra de 1º Ciclo', 'Magias Arcanas/Negra de 2º Ciclo', 'Magias Arcanas/Negra de 3º Ciclo', 'Magias Arcanas/Negra de 4º Ciclo', 'Magias Arcanas/Negra de 5º Ciclo', 'Magias Arcanas/Negra de 6º Ciclo', 'Magias Arcanas/Negra de 7º Ciclo', 'Magias Arcanas/Negra de 8º Ciclo', 'Magias Arcanas/Negra de 9º Ciclo', 'Magias Arcanas/Negra de 10º Ciclo'] },
    { label: 'Magias de Ciclo', opcoes: ['Truques de Ciclo', 'Magias de 1º Ciclo', 'Magias de 2º Ciclo', 'Magias de 3º Ciclo', 'Magias de 4º Ciclo', 'Magias de 5º Ciclo', 'Magias de 6º Ciclo', 'Magias de 7º Ciclo', 'Magias de 8º Ciclo', 'Magias de 9º Ciclo', 'Magias de 10º Ciclo'] },
    { label: 'Manifestações e Fusões', opcoes: ['Aura Pura', 'Projeção de Aura', 'Artes Marciais', 'Reforço Físico', 'Fusões Básicas', 'Fusões Avançadas', 'Ki', 'Domínio Simples', 'Nen', 'Respiração', 'Técnicas de Espada', 'Zona', 'Portões Internos', 'Kaio-Ken'] }
];

// Lê o que ficou guardado do importador (store só em memória) sem assinar o estado: em testes com useStore
// simulado (sem getState) vira no-op. Cópia por JSON: o que mora na store fica congelado (Immer).
const lerSalvoImportador = (chave) => {
    try {
        const salvo = typeof useStore.getState === 'function' ? useStore.getState()?.importadoresIA?.[chave] : null;
        return salvo ? JSON.parse(JSON.stringify(salvo)) : null;
    } catch (e) { return null; }
};
const guardarImportador = (chave, valor) => {
    try {
        const st = typeof useStore.getState === 'function' ? useStore.getState() : null;
        if (!st) return;
        const vazio = !String(valor.texto || '').trim() && valor.previa.length === 0 && valor.falhas.length === 0;
        if (vazio) { if (st.limparImportadorIA) st.limparImportadorIA(chave); return; }
        if (st.setImportadorIA) st.setImportadorIA(chave, JSON.parse(JSON.stringify(valor)));
    } catch (e) { /* sem store: só em memória do componente */ }
};

export function PoderesImportadorIA() {
    const ctx = usePoderesForm();
    const configIA = useStore(s => s.sextaFeiraConfig);
    const chaveSalva = chaveImportadorIA(ctx && ctx.meuNome);
    const [salvo] = useState(() => lerSalvoImportador(chaveSalva));
    const [aberto, setAberto] = useState(() => !!(salvo && ((salvo.texto || '').trim() || (salvo.previa || []).length)));
    const [textoDocs, setTextoDocs] = useState(() => (salvo && salvo.texto) || '');
    const [jsonResposta, setJsonResposta] = useState('');
    const [fase, setFase] = useState(() => (salvo && (salvo.previa || []).length ? 3 : 1));
    const [promptGerado, setPromptGerado] = useState('');
    const [previa, setPrevia] = useState(() => (salvo && salvo.previa) || []);
    const [falhas, setFalhas] = useState(() => (salvo && salvo.falhas) || []);
    const [origem, setOrigem] = useState('ia');
    const [lendo, setLendo] = useState(false);
    const [progresso, setProgresso] = useState(null);
    const [erroIA, setErroIA] = useState('');
    const controleRef = useRef(null);
    const montadoRef = useRef(true);
    const previaRef = useRef(previa);
    previaRef.current = previa;
    const configurada = !!(configIA && configIA.chaveGemini);

    useEffect(() => { montadoRef.current = true; return () => { montadoRef.current = false; if (controleRef.current) controleRef.current.abort(); }; }, []);
    // Texto, prévia e partes que falharam sobrevivem a trocar de página/aba do livro (o Grimório desmonta ao sair).
    // Grava com debounce (300ms) e descarrega o que estiver pendente ao sair.
    const valorImportadorRef = useRef({ texto: textoDocs, previa, falhas });
    valorImportadorRef.current = { texto: textoDocs, previa, falhas };
    useEffect(() => {
        const timer = setTimeout(() => guardarImportador(chaveSalva, valorImportadorRef.current), 300);
        return () => clearTimeout(timer);
    }, [chaveSalva, textoDocs, previa, falhas]);
    useEffect(() => () => guardarImportador(chaveSalva, valorImportadorRef.current), [chaveSalva]);

    if (!ctx) return null;
    const { lerImportacao, confirmarImportacao, abaAtual, minhaFicha: fichaImportacao, isMestre: ehMestreImportacao } = ctx;
    const faseDeVolta = origem === 'ia' ? 1 : 2;
    // Na prévia só as categorias liberadas para o personagem (core/categoriasPoder.js).
    const categoriasLiberadasImportacao = CATEGORIAS_PODER.filter(c => c.liberada(fichaImportacao) && (c.id !== 'habilidadeRaca' || ehMestreImportacao || abaAtual === 'habilidadeRaca')).map(c => c.id);

    // Lê a resposta da IA (colada) e abre a prévia (várias respostas podem ser somadas antes de gravar).
    const lerResposta = (texto) => {
        const fonte = typeof texto === 'string' ? texto : jsonResposta;
        const proxima = previa.reduce((m, it) => Math.max(m, it.chave), 0) + 1;
        const r = lerImportacao(fonte, proxima);
        if (!r.ok) { alert(r.erro); return false; }
        setOrigem('manual');
        setPrevia(atual => [...atual, ...r.itens]);
        setJsonResposta('');
        setFase(3);
        return true;
    };
    const gravandoRef = useRef(false);
    const gravarPrevia = () => {
        if (gravandoRef.current) return; // segundo clique enquanto o diálogo de exceção está aberto
        gravandoRef.current = true;
        const concluir = (total) => {
            if (total === 0) { alert('Nenhum item marcado para gravar.'); return; }
            alert(`Sincronização Concluída!\n\n🗡️ Inscritos: ${total}. Cada um foi para a aba da sua categoria.`);
            setPrevia([]);
            setFalhas([]);
            setErroIA('');
            setTextoDocs('');
            setPromptGerado('');
            setFase(1);
            setAberto(false);
        };
        // Com Habilidade de Raça sem acesso (só o Mestre) o resultado vem depois do diálogo de exceção.
        const r = confirmarImportacao(previa);
        if (r && typeof r.then === 'function') r.then(concluir).finally(() => { gravandoRef.current = false; });
        else { gravandoRef.current = false; concluir(r); }
    };

    const gerarPrompt = async () => {
        if (!textoDocs.trim()) return alert("Cole o texto primeiro!");
        const prompt = montarPromptImportacao(textoDocs, abaAtual, fichaImportacao);
        setPromptGerado(prompt);
        let copiou = false;
        try { await navigator.clipboard.writeText(prompt); copiou = true; } catch (e) { copiou = false; }
        alert(copiou ? "Instrução copiada! Cole na sua IA e traga o JSON gerado." : "Não consegui copiar sozinho: copie a instrução que apareceu na caixa e cole na sua IA.");
        setOrigem('manual');
        setFase(2);
    };

    // ✨ Uma etapa: manda as partes ao Gemini da mesa, em sequência, e abre a prévia com o que deu certo.
    const executarLeitura = async (partes, tentativaParcial) => {
        if (!configurada) { setErroIA(MENSAGEM_SEM_CHAVE); return; }
        if (!partes.length) { setErroIA('Cole o texto primeiro.'); return; }
        const aba = abaAtual; // a mesma aba vale para o prompt e para preparar os itens
        const controle = new AbortController();
        controleRef.current = controle;
        setErroIA('');
        setLendo(true);
        setProgresso({ indice: partes[0].indice, total: partes[0].total, texto: textoProgresso(partes[0].indice, partes[0].total) });
        try {
            const r = await transcreverEmPartes({
                chave: configIA.chaveGemini, modelo: configIA.modelo || MODELO_GEMINI_PADRAO, partes, aba, ficha: fichaImportacao, sinal: controle.signal,
                aoProgresso: (indice, total) => { if (montadoRef.current) setProgresso({ indice, total, texto: textoProgresso(indice, total) }); },
                jaExistentes: previaRef.current.map(it => it.objeto),
            });
            if (!montadoRef.current) return;
            const tentadas = new Set(partes.map(p => `${p.indice}_${p.total}`));
            setFalhas(atual => [...(tentativaParcial ? atual.filter(f => !tentadas.has(`${f.indice}_${f.total}`)) : []), ...r.falhas]);
            if (r.itens.length > 0) {
                const proxima = previaRef.current.reduce((m, it) => Math.max(m, it.chave), 0) + 1;
                const novos = prepararImportacao(r.itens, aba, proxima, fichaImportacao); // itens já validados: sem re-serializar
                setOrigem('ia');
                setPrevia(atual => [...atual, ...novos]);
                setFase(3);
            } else if (r.falhas.length === 0) setErroIA('A IA não encontrou habilidades nesse texto.');
        } catch (e) {
            if (montadoRef.current) setErroIA('Não consegui ler o texto com a IA. Tente de novo.');
        } finally {
            if (controleRef.current === controle) controleRef.current = null;
            if (montadoRef.current) { setLendo(false); setProgresso(null); }
        }
    };
    const lerComIA = () => {
        const partes = dividirEmPartes(textoDocs);
        executarLeitura(partes.map((texto, i) => ({ indice: i + 1, total: partes.length, texto })), false).catch(() => {});
    };
    const tentarDeNovo = (f) => { executarLeitura([{ indice: f.indice, total: f.total, texto: f.texto }], true).catch(() => {}); };
    const cancelarLeitura = () => { if (controleRef.current) controleRef.current.abort(); };

    return (
        <div className="grimorio-importar">
            <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm grimorio-importar-botao" onClick={() => setAberto(!aberto)}>
                {aberto ? 'Fechar Círculo de Invocação (IA)' : 'Abrir Círculo de Invocação (IA)'}
            </button>
            {aberto && (
                <div className="fade-in" style={{ marginTop: '10px', border: '1px dashed currentColor', padding: '15px', borderRadius: '8px', background: 'rgba(0,0,0,0.05)' }}>
                    {fase === 1 ? (
                        <>
                            <LerTextoComIA texto={textoDocs} onTexto={setTextoDocs} configurada={configurada} lendo={lendo} progresso={progresso} erro={erroIA} onLer={lerComIA} onCancelar={cancelarLeitura} />
                            <AvisoPartesFalhas falhas={falhas} lendo={lendo} onTentarDeNovo={tentarDeNovo} />
                            {previa.length > 0 && <button type="button" onClick={() => setFase(3)} style={{ width: '100%', marginTop: '10px', padding: '8px' }}>Ver prévia ({previa.length})</button>}
                            <LerDeImagemIA montarPrompt={() => montarPromptImportacao(TEXTO_DAS_IMAGENS, abaAtual, fichaImportacao)} onResposta={(texto) => { setJsonResposta(texto); const ok = lerResposta(texto); if (!ok) { setOrigem('manual'); setFase(2); } return ok; }} />
                            <details className="importador-ia-manual" open={!configurada || undefined}>
                                <summary>Modo manual (avançado)</summary>
                                <div className="importador-ia-dica">Sem usar chave: copie a instrução, leve a uma IA de sua escolha e cole aqui o JSON que ela devolver.</div>
                                <button type="button" onClick={gerarPrompt} style={{ width: '100%', marginTop: '10px', padding: '8px' }}>1. Copiar Feitiço de Extração (Prompt)</button>
                            </details>
                        </>
                    ) : fase === 3 ? (
                        <>
                            <AvisoPartesFalhas falhas={falhas} lendo={lendo} onTentarDeNovo={tentarDeNovo} />
                            {lendo && progresso && <div className="importador-ia-progresso" role="status" aria-live="polite">{progresso.texto} <button type="button" className="importador-ia-cancelar" onClick={cancelarLeitura}>Cancelar</button></div>}
                            {erroIA && <div className="importacao-aviso" role="alert">⚠️ {erroIA}</div>}
                            <ImportadorPrevia
                                categoriasPermitidas={categoriasLiberadasImportacao}
                                itens={previa}
                                onAtualizar={(chave, novo) => setPrevia(atual => atual.map(it => (it.chave === chave ? novo : it)))}
                                onRemover={(chave) => { const resto = previa.filter(it => it.chave !== chave); setPrevia(resto); if (resto.length === 0) setFase(faseDeVolta); }}
                                onConfirmar={gravarPrevia}
                                onVoltar={() => setFase(faseDeVolta)}
                                onAdicionarOutra={() => setFase(faseDeVolta)}
                            />
                        </>
                    ) : (
                        <>
                            <textarea readOnly value={promptGerado} onFocus={e => e.target.select()} aria-label="Instrução para a IA" style={{ width: '100%', height: '60px', background: 'transparent', padding: '10px', marginBottom: '10px', fontSize: '0.8em', opacity: 0.7 }} />
                            <textarea value={jsonResposta} onChange={e => setJsonResposta(e.target.value)} placeholder="Cole o Código Arcano (JSON) devolvido pela IA..." style={{ width: '100%', height: '120px', background: 'transparent', fontFamily: 'monospace', padding: '10px', resize: 'vertical' }} />
                            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                                <button onClick={() => setFase(1)} style={{ flex: 1, padding: '8px' }}>Voltar</button>
                                {previa.length > 0 && <button onClick={() => setFase(3)} style={{ flex: 1, padding: '8px' }}>Ver prévia ({previa.length})</button>}
                                <button onClick={lerResposta} style={{ flex: 2, padding: '8px' }}>2. Ler resposta e ver a prévia</button>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// 🔥 SUBSTITUI A SIDEBAR ANTIGA POR UM ÍNDICE NO TOPO DO LIVRO 🔥
export function PoderesNavegacaoLivro({ idBase = 'poderes-categoria' }) {
    const cenarioNav = useStore(s => s.cenario);
    const ctx = usePoderesForm();
    const fichaNav = ctx ? ctx.minhaFicha : null;
    const temDisponiveis = useMemo(() => disponiveisParaJogador(cenarioNav, fichaNav).length > 0, [cenarioNav, fichaNav]); // 📚 a aba de Habilidades de Raça aparece se a biblioteca tem algo para a Raça dele
    if (!ctx) return FALLBACK;
    const { abaAtual, trocarAba, minhaFicha, isMestre, moverPoder } = ctx;

    // Habilidades/Formas/Poderes sempre; Oculares/Infinity/Singularidade só se o Mestre liberou na ficha (Marcados > pág. 4)
    // ou se a ficha já tem poderes ali (os dados nunca ficam escondidos). Lista única em core/categoriasPoder.js.
    const abas = categoriasVisiveisNaFicha(minhaFicha, { isMestre, comDisponiveis: temDisponiveis }).map(c => ({ id: c.id, rotulo: c.rotulo }));
    const abaEfetiva = abas.some(a => a.id === abaAtual) ? abaAtual : 'habilidade';
    const mostrarDicaMestre = !!isMestre && categoriasNaoLiberadas(minhaFicha).length > 0;
    const grau = abaAtual === 'singularidade' ? textoGrauSingularidade(minhaFicha) : '';

    // Setas esquerda/direita (e Home/End) movem a seleção e o foco entre as categorias (roving tabindex).
    const aoTeclar = (e) => {
        const idx = Math.max(0, abas.findIndex(a => a.id === abaEfetiva));
        let prox = -1;
        if (e.key === 'ArrowRight') prox = (idx + 1) % abas.length;
        else if (e.key === 'ArrowLeft') prox = (idx - 1 + abas.length) % abas.length;
        else if (e.key === 'Home') prox = 0;
        else if (e.key === 'End') prox = abas.length - 1;
        if (prox < 0) return;
        e.preventDefault();
        trocarAba(abas[prox].id);
        const el = document.getElementById(`${idBase}-aba-${abas[prox].id}`);
        if (el) el.focus();
    };

    return (
        <>
            <div className="grimorio-abas grimorio-abas--categorias" role="tablist" aria-label="Categorias do Livro dos Poderes" onKeyDown={aoTeclar}>
                {/* 📦 Soltar um cartão numa aba move o item para essa categoria; parado em cima, a aba abre (para soltar numa pasta dela). */}
                {abas.map(a => (
                    <AlvoSoltarPoder as="button" key={a.id} id={`${idBase}-aba-${a.id}`} type="button" role="tab" aria-selected={abaEfetiva === a.id} aria-controls={`${idBase}-painel`} tabIndex={abaEfetiva === a.id ? 0 : -1} className={`grimorio-aba${abaEfetiva === a.id ? ' ativa' : ''}`} onClick={() => trocarAba(a.id)}
                        aoSoltar={(id) => moverPoder && moverPoder(id, { categoria: a.id })}
                        aoDemorar={a.id === abaEfetiva ? undefined : () => trocarAba(a.id)}>
                        {a.rotulo}
                    </AlvoSoltarPoder>
                ))}
            </div>
            {abaAtual === 'singularidade' && <p className="grimorio-aba-dica grimorio-aba-dica--grau">{grau ? `Singularidade ${grau}. ` : ''}Impossível de copiar ou ensinar.</p>}
            {abaAtual === 'infinity' && <p className="grimorio-aba-dica">Infinity permite cópia (Mimetismo).</p>}
            {abaAtual === 'habilidadeRaca' && <p className="grimorio-aba-dica">Habilidades de Raça dependem da Raça do personagem: só o Mestre concede e define quais Raças têm acesso.{isMestre ? ' Ao gravar uma nova, o acesso começa com a Raça atual do personagem; ajuste em "Raças com acesso" no cartão.' : ''}{isMestre && <>{' '}<BotaoCatalogoRacas /></>}</p>}
            {mostrarDicaMestre && <p className="grimorio-aba-dica" role="note">{DICA_LIBERAR_CATEGORIAS}</p>}
        </>
    );
}

// Seção recolhível do formulário: o corpo fica SEMPRE montado (só escondido por CSS), então o estado e os campos
// não se perdem ao recolher. O cabeçalho mostra um resumo do que está preenchido e um aviso, se houver.
function SecaoForm({ id, titulo, resumo, erro, aberta, onAlternar, children }) {
    const uid = useId();
    const idCorpo = `grimorio-form-secao-${id}-${uid}`;
    return (
        <section className={`grimorio-form-secao${aberta ? ' aberta' : ''}${erro ? ' com-erro' : ''}`}>
            <button type="button" className="grimorio-form-secao-cab" aria-expanded={!!aberta} aria-controls={idCorpo} onClick={onAlternar}>
                <span className="grimorio-form-secao-seta" aria-hidden="true">{aberta ? '▾' : '▸'}</span>
                <span className="grimorio-form-secao-titulo">{titulo}</span>
                {resumo ? <span className="grimorio-form-secao-resumo">{resumo}</span> : null}
                {erro ? <span className="grimorio-form-secao-erro" role="status">⚠ {erro}</span> : null}
            </button>
            <div id={idCorpo} className="grimorio-form-secao-corpo">
                {children}
            </div>
        </section>
    );
}

export function PoderesFormEditor() {
    const ctx = usePoderesForm();
    const rascunhoCtx = ctx?.rascunhoAtual;
    // Resumo e "tem algo pra cancelar" só recalculam quando o rascunho muda de referência.
    const resumos = useMemo(() => (rascunhoCtx ? resumirSecoes(rascunhoCtx) : null), [rascunhoCtx]);
    const rascunhoComConteudo = useMemo(() => rascunhoTemConteudo(rascunhoCtx), [rascunhoCtx]);
    if (!ctx) return FALLBACK;
    const {
        abaAtual, poderEditandoId, nomePoder, setNomePoder,
        poderVertente, setPoderVertente, poderElemento, setPoderElemento,
        elementosAfetados, setElementosAfetados,
        imagemUrl, setImagemUrl, uploadingImg, handleImageUpload,
        dadosQtd, setDadosQtd, dadosFaces, setDadosFaces,
        dadosExtraPoder, setDadosExtraPoder, statusFatoresPoder, setStatusFatoresPoder, formulaDanoTexto, setFormulaDanoTexto, formulaDanoAviso, aplicarFormulaDano,
        custoPercentual, setCustoPercentual, custoPercentualMax, setCustoPercentualMax, semComoPoder, setSemComoPoder, danoVerdadeiroPoder, setDanoVerdadeiroPoder, semDefesaPoder, setSemDefesaPoder, tipoAcao, setTipoAcao, usoPoder, setUsoPoder, gatilhosPoder, setGatilhosPoder, gatilhosDescartados, contadoresParaGatilhos, usosMaxPoder, setUsosMaxPoder, usosPorPoder, setUsosPorPoder, custoTurnoPoder, setCustoTurnoPoder, custoTurnoExtrasPoder, setCustoTurnoExtrasPoder, cobrarAoAtivarPoder, setCobrarAoAtivarPoder, recargaTurnosPoder, setRecargaTurnosPoder, reutilizacaoPoder, setReutilizacaoPoder, escudoPoder, setEscudoPoder, cenaAtivaId, poderAlcance, setPoderAlcance, poderEmpurrao, setPoderEmpurrao, poderArremesso, setPoderArremesso, origemPoder, setOrigemPoder, requisitosPoder, setRequisitosPoder,
        poderArea, setPoderArea, armaVinculada, setArmaVinculada,
        maestriaPoder, setMaestriaPoder, fadigaPorUsoPoder, setFadigaPorUsoPoder,
        maestriaRequeridaPoder, setMaestriaRequeridaPoder,
        pastaPoder, setPastaPoder, pastasExistentes,
        estagiosEditor, setEstagiosEditor,
        descricaoPoder, setDescricaoPoder,
        nomeEfeito, setNomeEfeito, novoAtr, setNovoAtr, novoProp, setNovoProp, novoVal, setNovoVal,
        novoQuando, setNovoQuando, novoEscopo, setNovoEscopo, novoQuandoPassivo, setNovoQuandoPassivo, novoEscopoPassivo, setNovoEscopoPassivo,
        novoEscala, setNovoEscala, novoEscalaPassivo, setNovoEscalaPassivo,
        addEfeitoTemp, efeitosTemp, removerEfeitoTemp, editarEfeitoTemp,
        nomeEfeitoPassivo, setNomeEfeitoPassivo, novoAtrPassivo, setNovoAtrPassivo,
        novoPropPassivo, setNovoPropPassivo, novoValPassivo, setNovoValPassivo,
        addEfeitoPassivoTemp, efeitosTempPassivos, removerEfeitoPassivoTemp, editarEfeitoPassivoTemp,
        salvarNovoPoder, cancelarEdicaoComConfirmacao, formRef, minhaFicha,
        secoesAbertas, setSecoesAbertas, rascunhoAtual
    } = ctx;
    // Contextos antigos/mockados podem não trazer os campos da fórmula de dano.
    const dadosExtraLista = dadosExtraPoder || [];
    const fatoresObj = statusFatoresPoder || {};

    const sing = SINGULAR[abaAtual] || 'Poder/Habilidade';
    const abertas = secoesAbertas || {};
    const todasAbertas = SECOES_FORM.every(id => abertas[id]);
    const alternar = (id) => setSecoesAbertas({ ...abertas, [id]: !abertas[id] });
    const alternarTodas = () => setSecoesAbertas(SECOES_FORM.reduce((acc, id) => ({ ...acc, [id]: !todasAbertas }), {}));
    const secao = (id, titulo, filhos) => (
        <SecaoForm id={id} titulo={titulo} resumo={resumos[id].resumo} erro={resumos[id].erro} aberta={!!abertas[id]} onAlternar={() => alternar(id)}>
            {filhos}
        </SecaoForm>
    );
    const temAlgoPraCancelar = !!poderEditandoId || rascunhoComConteudo;

    return (
        <div ref={formRef} className="grimorio-form">
            <div className={`grimorio-form-banner${poderEditandoId ? ' editando' : ''}`}>
                <h3 className="grimorio-form-titulo">{poderEditandoId ? `✎ Reescrevendo: ${nomePoder}` : `✎ Criar Novo(a) ${sing}`}</h3>
                <div className="grimorio-form-banner-acoes">
                    {poderEditandoId && <button type="button" className="btn-neon btn-red grimorio-btn grimorio-btn--sm grimorio-form-btn-cancelar-edicao" onClick={cancelarEdicaoComConfirmacao}>✖ Cancelar edição</button>}
                    <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm grimorio-form-btn-expandir" onClick={alternarTodas}>{todasAbertas ? 'Recolher tudo' : 'Expandir tudo'}</button>
                </div>
            </div>

            {/* BÁSICO: o que identifica a técnica */}
            {secao('basico', '📖 Básico', (
                <div className="grimorio-form-grade">
                    <label className="grimorio-form-campo grimorio-form-span-tudo">
                        <span className="grimorio-form-rotulo">Nome</span>
                        <input type="text" className="grimorio-form-nome" placeholder="Nome (Ex: Chama Imortal)" value={nomePoder} onChange={e => setNomePoder(e.target.value)} />
                    </label>
                    {/* ⚔️ Como se usa (core/usoHabilidade.js). Forma é sempre Liga/Desliga. */}
                    {abaAtual !== 'forma' && setUsoPoder && (
                        <div className="grimorio-form-campo grimorio-form-span-tudo">
                            <span className="grimorio-form-rotulo">Como se usa</span>
                            <div className="uso-habilidade-opcoes" role="radiogroup" aria-label="Como se usa">
                                {USOS_HABILIDADE.map(u => (
                                    <label key={u.id} className={`uso-habilidade-opcao${normalizarUsoHabilidade(usoPoder) === u.id ? ' ativa' : ''}`} title={u.dica}>
                                        <input type="radio" name="uso-habilidade" value={u.id} checked={normalizarUsoHabilidade(usoPoder) === u.id} onChange={() => setUsoPoder(u.id)} />
                                        {u.rotulo}
                                    </label>
                                ))}
                            </div>
                            <span className="grimorio-form-dica">{(USOS_HABILIDADE.find(u => u.id === normalizarUsoHabilidade(usoPoder)) || USOS_HABILIDADE[0]).dica}</span>
                        </div>
                    )}
                    <label className="grimorio-form-campo grimorio-form-span2">
                        <span className="grimorio-form-rotulo">Natureza da Magia</span>
                        <select value={poderVertente} onChange={e => setPoderVertente(e.target.value)}>
                            <option value="">Padrão (Dano / Efeito Direto)</option>
                            {VERTENTES.map(v => <option key={v.id} value={v.id}>{v.icone} {v.rotulo} ({v.dica})</option>)}
                        </select>
                    </label>
                    {(poderVertente || '').toLowerCase().includes('elemental') && (
                        <>
                            <label className="grimorio-form-campo grimorio-form-span2 fade-in">
                                <span className="grimorio-form-rotulo">Elemento Principal</span>
                                <select value={poderElemento} onChange={e => setPoderElemento(e.target.value)}>
                                    <option value="">Selecione a raiz elemental...</option>
                                    {ELEMENTOS_OPCOES.map(grupo => (
                                        <optgroup key={grupo.label} label={grupo.label}>
                                            {grupo.opcoes.map(el => <option key={el} value={el}>{rotuloComPolaridade(el)}</option>)}
                                        </optgroup>
                                    ))}
                                </select>
                            </label>
                            <label className="grimorio-form-campo grimorio-form-span2 fade-in">
                                <span className="grimorio-form-rotulo">Afeta/Consome</span>
                                <input type="text" placeholder="Quais elementos engole?" value={elementosAfetados} onChange={e => setElementosAfetados(e.target.value)} />
                            </label>
                        </>
                    )}
                    <div className="grimorio-form-campo grimorio-form-span-tudo">
                        <span className="grimorio-form-rotulo">Imagem</span>
                        <div className="grimorio-form-imagem">
                            {String(imagemUrl || '').startsWith('data:')
                                ? <span className="grimorio-form-anexada">✅ Imagem anexada</span>
                                : <input type="text" placeholder="URL da Imagem..." value={imagemUrl} onChange={e => setImagemUrl(e.target.value)} />}
                            <label className={`grimorio-form-anexar${uploadingImg ? ' enviando' : ''}`}>
                                {uploadingImg ? 'Enviando...' : '📁 Anexar'}
                                <input type="file" accept="image/png, image/jpeg, image/gif, image/webp" onChange={handleImageUpload} className="grimorio-form-arquivo" disabled={uploadingImg} />
                            </label>
                            {imagemUrl && (
                                <>
                                    <img className="grimorio-form-previa" src={imagemUrl} alt="Prévia da imagem" />
                                    <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={() => setImagemUrl('')}>✖ Tirar imagem</button>
                                </>
                            )}
                        </div>
                        <span className="grimorio-form-dica">Enquanto estiver ligado, esta imagem substitui o rosto do personagem no Mapa e na call.</span>
                    </div>
                    <label className="grimorio-form-campo grimorio-form-span-tudo">
                        <span className="grimorio-form-rotulo">Descrição</span>
                        <textarea className="grimorio-form-descricao" placeholder="Descrição / Efeito Narrativo..." value={descricaoPoder} onChange={e => setDescricaoPoder(e.target.value)} />
                    </label>
                </div>
            ))}

            {/* ORIGEM E REQUISITOS: de onde nasce e o que precisa para usar (core/requisitosHabilidade.js) */}
            {secao('origem', '🌳 Origem e Requisitos', (
                <div className="grimorio-form-grade">
                    <div className="grimorio-form-campo grimorio-form-span-tudo">
                        {/* Só monta aberto (o estado fica no contexto): evita listar o livro inteiro em selects escondidos. */}
                        {abertas.origem && setOrigemPoder && setRequisitosPoder
                            ? <OrigemRequisitosCampos ficha={minhaFicha} chaveAtual={poderEditandoId !== null && poderEditandoId !== undefined && poderEditandoId !== '' ? `poder:${poderEditandoId}` : ''} origem={origemPoder} setOrigem={setOrigemPoder} requisitos={requisitosPoder} setRequisitos={setRequisitosPoder} />
                            : null}
                    </div>
                </div>
            ))}

            {/* COMBATE: dados, custo, alcance e ação */}
            {secao('combate', '⚔️ Combate', (
                <div className="grimorio-form-grade">
                    <label className="grimorio-form-campo"><span className="grimorio-form-rotulo">Qtd Dados</span><input type="number" min="0" value={dadosQtd} onChange={e => setDadosQtd(e.target.value)} className="grimorio-form-num" /></label>
                    <label className="grimorio-form-campo"><span className="grimorio-form-rotulo">Faces (d)</span><input type="number" min="1" value={dadosFaces} onChange={e => setDadosFaces(e.target.value)} className="grimorio-form-num" /></label>
                    <div className="grimorio-form-campo grimorio-form-span-tudo">
                        <span className="grimorio-form-rotulo">Fórmula de dano (colar)</span>
                        <div className="grimorio-formula">
                            <input type="text" aria-label="Fórmula de dano" placeholder="Ex.: 100d4+25d10+3*dex+3*PM" value={formulaDanoTexto || ''} onChange={e => setFormulaDanoTexto(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); aplicarFormulaDano(); } }} />
                            <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={aplicarFormulaDano} disabled={!String(formulaDanoTexto || '').trim()} title="Preenche os dados, os dados extras e os fatores N x atributo (só valem no dano)">Aplicar</button>
                        </div>
                        {formulaDanoAviso && <p className="grimorio-formula-aviso" role="status">{formulaDanoAviso}</p>}
                        {(dadosExtraLista.length > 0 || Object.keys(fatoresObj).length > 0) && (
                            <div className="grimorio-formula-resumo">
                                {dadosExtraLista.map((d, i) => (
                                    <span key={`dx-${i}`} className="grimorio-formula-chip">+{d.qtd}d{d.faces}<button type="button" aria-label={`Remover o dado extra ${d.qtd}d${d.faces}`} onClick={() => setDadosExtraPoder(dadosExtraLista.filter((_, j) => j !== i))}>✖</button></span>
                                ))}
                                {Object.keys(fatoresObj).map(a => (
                                    <span key={`sf-${a}`} className="grimorio-formula-chip">{fatoresObj[a]}x {a}<button type="button" aria-label={`Remover o fator de ${a}`} onClick={() => { const { [a]: _removido, ...resto } = fatoresObj; setStatusFatoresPoder(resto); }}>✖</button></span>
                                ))}
                            </div>
                        )}
                    </div>
                    <label className="grimorio-form-campo"><span className="grimorio-form-rotulo">Custo (%)</span><input type="number" min="0" value={custoPercentual} onChange={e => setCustoPercentual(e.target.value)} className="grimorio-form-num" /></label>
                    <label className="grimorio-form-campo"><span className="grimorio-form-rotulo">Custo Máx (%)</span><input type="number" min="0" value={custoPercentualMax} onChange={e => setCustoPercentualMax(e.target.value)} title="Margem de Custo: do Custo (%) até este máximo. Vale ao conjurar como Poder." className="grimorio-form-num" /></label>
                    <label className="grimorio-form-campo"><span className="grimorio-form-rotulo">Alcance (Q)</span><input type="number" min="0" step="0.5" value={poderAlcance} onChange={e => setPoderAlcance(e.target.value)} className="grimorio-form-num" /></label>
                    <label className="grimorio-form-campo" title="Quantas casas o alvo é empurrado (ou puxado) quando o golpe acerta."><span className="grimorio-form-rotulo">👊 Empurra/Puxa (Q)</span><input type="number" min="0" max="30" placeholder="0" value={poderEmpurrao || ''} onChange={e => setPoderEmpurrao(e.target.value)} className="grimorio-form-num" /></label>
                    {Number(poderEmpurrao) > 0 && <div className="grimorio-form-campo grimorio-form-span2"><ArremessoTecnicaCampos valor={poderArremesso} aoMudar={setPoderArremesso} /></div>}
                    <label className="grimorio-form-campo"><span className="grimorio-form-rotulo">Área (Q)</span><input type="number" min="0" step="0.5" value={poderArea} onChange={e => setPoderArea(e.target.value)} className="grimorio-form-num" /></label>
                    <label className="grimorio-form-campo grimorio-form-span2">
                        <span className="grimorio-form-rotulo">Ação gasta</span>
                        <select value={usoPoder === 'infusao' && abaAtual !== 'forma' ? 'bonus' : tipoAcao} disabled={usoPoder === 'infusao' && abaAtual !== 'forma'} onChange={e => setTipoAcao(e.target.value)} title="Que tipo de Ação custa usar esta técnica (o sistema desconta Ação, Ação Bônus e Reação). Automático: se a técnica eleva o Poder Calculado, ligar gasta uma Reação; escolha Ação Livre para ligar de graça.">{TIPOS_ACAO_TECNICA.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select>
                    </label>
                    <label className="grimorio-form-campo grimorio-form-span2">
                        <span className="grimorio-form-rotulo">Arma (Opc.)</span>
                        <select value={armaVinculada} onChange={e => setArmaVinculada(e.target.value)}>
                            <option value="">Livre</option>
                            {(minhaFicha?.inventario || []).filter(i => i.tipo === 'arma').map(arma => (
                                <option key={arma.id} value={String(arma.id)}>{arma.nome}</option>
                            ))}
                        </select>
                    </label>
                    <div className="grimorio-form-campo grimorio-form-span2">
                        <span className="grimorio-form-rotulo">Como Poder</span>
                        <label className="grimorio-form-check"><input type="checkbox" checked={!!semComoPoder} onChange={e => setSemComoPoder(e.target.checked)} /> Vetar</label>
                    </div>
                    <div className="grimorio-form-campo grimorio-form-span2">
                        <span className="grimorio-form-rotulo">Tipo de dano</span>
                        <label className="grimorio-form-check"><input type="checkbox" checked={!!danoVerdadeiroPoder} onChange={e => setDanoVerdadeiroPoder(e.target.checked)} title="Ignora quaisquer resistências e imunidades do alvo ao usar este poder em um golpe." /> 💀 Este poder causa Dano Verdadeiro</label>
                    </div>
                    {setSemDefesaPoder && normalizarUsoHabilidade(usoPoder) !== 'direto' && (
                        <div className="grimorio-form-campo grimorio-form-span2">
                            <span className="grimorio-form-rotulo">Defesa do alvo</span>
                            <SemDefesaCampos valor={semDefesaPoder} onChange={setSemDefesaPoder} />
                        </div>
                    )}
                </div>
            ))}

            {/* EFEITOS: matemática ativa e passiva */}
            {secao('efeitos', '➕ Efeitos', (
                <>
                    {/* 🎯 BONUS_ACERTO (pedido do usuário): bônus de Acerto que só conta enquanto ESTA
                        Habilidade específica estiver "★ ATIVADA" -- ligue-a antes de rolar Acerto pelo ataque
                        que ela representa, e desligue depois, pra não ficar somando em outros ataques. Some-se
                        com o de outras Habilidades que também estejam Ativas ao mesmo tempo (ver
                        core/attributes.js > getPoderesDefesa), então mantenha só a do ataque em uso ligada. */}
                    <div className="grimorio-form-bloco-titulo">
                        <h4>➕ Efeitos Matemáticos Ativos</h4>
                        <details className="grimorio-form-ajuda">
                            <summary aria-label="Ajuda sobre os efeitos" title="Ajuda sobre os efeitos">?</summary>
                            <p>Dica: use a propriedade BONUS_ACERTO pra um bônus de Acerto que só vale enquanto esta Habilidade estiver "★ Ativada" (ligue antes do ataque, desligue depois). Para dar uma Reação à técnica, escolha um atributo ↩️ REAÇÕES (quando usar) e, em propriedade, o que ela faz; o valor é a % (REDUZIR_DANO) ou o +N (AUMENTAR_CA), nos outros use 0. Efeito Passivo vale sempre; Ativo só com a técnica ligada. Os atributos 🔍 IDENTIFICAÇÃO (propriedade BASE, valor 0) fazem a técnica revelar o tipo do ataque recebido (Físico/Energético/Elemento) e a Energia gasta nele.</p>
                        </details>
                    </div>
                    <input type="text" className="grimorio-form-efeito-nome" placeholder="Nome do Efeito" value={nomeEfeito} onChange={e => setNomeEfeito(e.target.value)} />
                    <div className="grimorio-form-efeito-linha">
                        <select value={novoAtr} onChange={e => { setNovoAtr(e.target.value); setNovoProp(ajustarPropriedade(e.target.value, novoProp)); if (!escopoSobrevive(novoEscopo, e.target.value, ajustarPropriedade(e.target.value, novoProp))) setNovoEscopo(''); }}>
                            {ATRIBUTOS_PODERES.map(grupo => (
                                <optgroup key={grupo.label} label={grupo.label}>
                                    {grupo.options.map(a => <option key={a} value={a}>{a === 'dano_dados' ? 'DADO DE DANO' : a.replace(/_/g, ' ').toUpperCase()}</option>)}
                                </optgroup>
                            ))}
                        </select>
                        <select value={novoProp} onChange={e => setNovoProp(e.target.value)}>
                            {getPropriedadesDoAtributo(novoAtr).map(p => <option key={p} value={p}>{rotuloPropriedade(p)}</option>)}
                        </select>
                        <input type="text" className="grimorio-form-efeito-valor" placeholder={novoAtr === 'dano_dados' ? 'Ex.: 20d6' : novoProp === 'cura_percentual' ? '% (300 = x4)' : 'Valor'} value={novoVal} onChange={e => setNovoVal(e.target.value)} />
                        <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm grimorio-form-efeito-add" onClick={addEfeitoTemp} title="Adicionar efeito ativo">+</button>
                    </div>
                    <CondicaoDoEfeito atributo={novoAtr} propriedade={novoProp} quando={novoQuando} onQuando={setNovoQuando} escopo={novoEscopo} onEscopo={setNovoEscopo} />
                    <EscalaContadorEfeito atributo={novoAtr} contadores={contadoresParaGatilhos} valor={novoEscala} onChange={setNovoEscala} />

                    <div className="grimorio-form-efeito-lista">
                        {efeitosTemp.map((e, i) => {
                            const isMult = ['mbase', 'mgeral', 'mformas', 'mabs', 'munico'].includes((e.propriedade || '').toLowerCase());
                            return (
                                <div key={i} className="grimorio-form-efeito-item">
                                    <span><strong>{e.nome || '(Sem nome)'}</strong> [{(e.atributo || '').replace(/_/g, ' ').toUpperCase()}] - [{rotuloPropriedade(e.propriedade)}]: <strong>{isMult ? '(x)' : percentualDeCura(e) !== null ? '(%)' : '(+)'}</strong> <ValorDoEfeito efeito={e} onChange={novo => editarEfeitoTemp(i, novo)} />{percentualDeCura(e) !== null && <em className="grimorio-efeito-vira-poder"> 💚 cura {textoCuraPercentual(percentualDeCura(e))}</em>}{textoCondicaoEfeito(e)}{viraPoderDireto(e) && <em className="grimorio-efeito-vira-poder"> ⚡ vale como Poder direto ({(e.propriedade || '').toUpperCase()})</em>}</span>
                                    <button type="button" className="grimorio-form-efeito-remover" onClick={() => removerEfeitoTemp(i)} title="Remover efeito">✖</button>
                                </div>
                            );
                        })}
                    </div>

                    {/* SEÇÃO MATEMÁTICA PASSIVA */}
                    <div className="grimorio-form-bloco-titulo separado">
                        <h4>🛡️ Efeitos Passivos (Sempre Ligados)</h4>
                    </div>
                    <input type="text" className="grimorio-form-efeito-nome" placeholder="Nome do Efeito Passivo" value={nomeEfeitoPassivo} onChange={e => setNomeEfeitoPassivo(e.target.value)} />
                    <div className="grimorio-form-efeito-linha">
                        <select value={novoAtrPassivo} onChange={e => { setNovoAtrPassivo(e.target.value); setNovoPropPassivo(ajustarPropriedade(e.target.value, novoPropPassivo)); if (!escopoSobrevive(novoEscopoPassivo, e.target.value, ajustarPropriedade(e.target.value, novoPropPassivo))) setNovoEscopoPassivo(''); }}>
                            {ATRIBUTOS_PODERES.map(grupo => (
                                <optgroup key={grupo.label} label={grupo.label}>
                                    {grupo.options.map(a => <option key={a} value={a}>{a === 'dano_dados' ? 'DADO DE DANO' : a.replace(/_/g, ' ').toUpperCase()}</option>)}
                                </optgroup>
                            ))}
                        </select>
                        <select value={novoPropPassivo} onChange={e => setNovoPropPassivo(e.target.value)}>
                            {getPropriedadesDoAtributo(novoAtrPassivo).map(p => <option key={p} value={p}>{rotuloPropriedade(p)}</option>)}
                        </select>
                        <input type="text" className="grimorio-form-efeito-valor" placeholder={novoAtrPassivo === 'dano_dados' ? 'Ex.: 20d6' : novoPropPassivo === 'cura_percentual' ? '% (300 = x4)' : 'Valor'} value={novoValPassivo} onChange={e => setNovoValPassivo(e.target.value)} />
                        <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm grimorio-form-efeito-add" onClick={addEfeitoPassivoTemp} title="Adicionar efeito passivo">+</button>
                    </div>
                    <CondicaoDoEfeito atributo={novoAtrPassivo} propriedade={novoPropPassivo} quando={novoQuandoPassivo} onQuando={setNovoQuandoPassivo} escopo={novoEscopoPassivo} onEscopo={setNovoEscopoPassivo} />
                    <EscalaContadorEfeito atributo={novoAtrPassivo} contadores={contadoresParaGatilhos} valor={novoEscalaPassivo} onChange={setNovoEscalaPassivo} />

                    <div className="grimorio-form-efeito-lista">
                        {efeitosTempPassivos.map((e, i) => {
                            const isMult = ['mbase', 'mgeral', 'mformas', 'mabs', 'munico'].includes((e.propriedade || '').toLowerCase());
                            return (
                                <div key={i} className="grimorio-form-efeito-item passivo">
                                    <span>[PASSIVO] <strong>{e.nome || '(Sem nome)'}</strong> [{(e.atributo || '').replace(/_/g, ' ').toUpperCase()}] - [{rotuloPropriedade(e.propriedade)}]: <strong>{isMult ? '(x)' : percentualDeCura(e) !== null ? '(%)' : '(+)'}</strong> <ValorDoEfeito efeito={e} onChange={novo => editarEfeitoPassivoTemp(i, novo)} />{percentualDeCura(e) !== null && <em className="grimorio-efeito-vira-poder"> 💚 cura {textoCuraPercentual(percentualDeCura(e))}</em>}{textoCondicaoEfeito(e)}{viraPoderDireto(e) && <em className="grimorio-efeito-vira-poder"> ⚡ vale como Poder direto ({(e.propriedade || '').toUpperCase()})</em>}</span>
                                    <button type="button" className="grimorio-form-efeito-remover" onClick={() => removerEfeitoPassivoTemp(i)} title="Remover efeito passivo">✖</button>
                                </div>
                            );
                        })}
                    </div>
                </>
            ))}

            {/* GATILHOS: o editor ocupa a largura toda da seção */}
            {secao('gatilhos', '🔔 Gatilhos', (
                <>
                <ConstrutorProgressao />
                <ContadoresDoPoderEditor />
                <GatilhosEditor gatilhos={gatilhosPoder} onChange={setGatilhosPoder} descartados={gatilhosDescartados} contadores={contadoresParaGatilhos || minhaFicha?.contadores} poderes={minhaFicha?.poderes} followUps={followUpsDaFicha(minhaFicha)} />
                </>
            ))}

            {/* AVANÇADO: usos, recarga, escudo, estágios, maestria e pasta */}
            {secao('avancado', '⚙️ Avançado', (
                <>
                    <div className="grimorio-form-grade">
                        <div className="grimorio-form-campo grimorio-form-span2">
                            <span className="grimorio-form-rotulo">Usos</span>
                            <div className="usos-poder-campo"><input type="number" min="0" max="99" placeholder="∞" aria-label="Usos máximos (vazio = ilimitado)" value={usosMaxPoder} onChange={e => setUsosMaxPoder(e.target.value)} title="Quantas vezes pode ser ligada. Vazio ou 0 = ilimitado." /><select aria-label="Os usos renovam" value={usosPorPoder} onChange={e => setUsosPorPoder(e.target.value)} title="Quando os usos renovam: ao trocar de cena (ou descansar) ou só ao descansar."><option value="cena">por cena</option><option value="descanso">por descanso</option></select></div>
                        </div>
                        <div className="grimorio-form-campo grimorio-form-span2">
                            <span className="grimorio-form-rotulo">Recarga (turnos)</span>
                            <input type="text" maxLength={10} placeholder="0 ou 1d4+1" aria-label="Recarga em turnos (0 = sem recarga)" value={recargaTurnosPoder} onChange={e => setRecargaTurnosPoder(e.target.value)} title="Turnos do dono a esperar depois de ligar antes de poder ligar de novo. Aceita dado (1d4+1), sorteado a cada uso. Vazio ou 0 = sem recarga." className="grimorio-form-num" />
                        </div>
                        <div className="grimorio-form-campo grimorio-form-span-tudo">
                            <span className="grimorio-form-rotulo">{normalizarUsoHabilidade(usoPoder) === 'direto' ? 'Custo ao usar' : 'Custo por turno ligado'}</span>
                            <div className="custo-turno-campo"><input type="number" min="0" placeholder="0" aria-label="Custo por turno (vazio = sem custo)" value={custoTurnoPoder.valor} onChange={e => setCustoTurnoPoder({ ...custoTurnoPoder, valor: e.target.value })} title="Energia cobrada no início de cada turno enquanto o Poder está ligado. Vazio ou 0 = sem custo. Sem energia, o Poder desliga." /><select aria-label="Modo do custo por turno" value={custoTurnoPoder.modo} onChange={e => setCustoTurnoPoder({ ...custoTurnoPoder, modo: e.target.value })}><option value="fixo">fixo</option><option value="percMax">% do máx.</option></select><select aria-label="Energia do custo por turno" value={custoTurnoPoder.energia} onChange={e => setCustoTurnoPoder({ ...custoTurnoPoder, energia: e.target.value })}>{ENERGIAS_CUSTO.map(en => <option key={en} value={en}>{en}</option>)}</select></div>
                            {custoTurnoExtrasPoder.map((ex, ix) => (
                                <div className="custo-turno-campo" key={ix}>
                                    <input type="number" min="0" placeholder="0" aria-label={`Custo por turno extra ${ix + 1}`} value={ex.valor} onChange={e => setCustoTurnoExtrasPoder(custoTurnoExtrasPoder.map((x, j) => (j === ix ? { ...x, valor: e.target.value } : x)))} />
                                    <select aria-label={`Modo do custo por turno extra ${ix + 1}`} value={ex.modo} onChange={e => setCustoTurnoExtrasPoder(custoTurnoExtrasPoder.map((x, j) => (j === ix ? { ...x, modo: e.target.value } : x)))}><option value="fixo">fixo</option><option value="percMax">% do máx.</option></select>
                                    <select aria-label={`Energia do custo por turno extra ${ix + 1}`} value={ex.energia} onChange={e => setCustoTurnoExtrasPoder(custoTurnoExtrasPoder.map((x, j) => (j === ix ? { ...x, energia: e.target.value } : x)))}>{ENERGIAS_CUSTO.map(en => <option key={en} value={en}>{en}</option>)}</select>
                                    <button type="button" className="btn-neon grimorio-btn-mini" aria-label={`Remover custo por turno extra ${ix + 1}`} onClick={() => setCustoTurnoExtrasPoder(custoTurnoExtrasPoder.filter((_, j) => j !== ix))}>✕</button>
                                </div>
                            ))}
                            {custoTurnoExtrasPoder.length + 1 < LIMITE_CUSTOS_POR_TURNO && (
                                <button type="button" className="btn-neon grimorio-btn-mini" title="Cobra também outra energia a cada turno (ex.: 10% de Corpo e 10% de Aura)" onClick={() => setCustoTurnoExtrasPoder([...custoTurnoExtrasPoder, { modo: 'percMax', valor: '', energia: 'aura' }])}>+ outra energia</button>
                            )}
                            <label className="grimorio-form-check" title="Ao ligar o Poder, cobra o custo por turno uma vez, e cada vez que desligar e ligar de novo (sem energia, ele não liga). Nos turnos seguintes continua cobrando como sempre."><input type="checkbox" checked={cobrarAoAtivarPoder} onChange={e => setCobrarAoAtivarPoder(e.target.checked)} /> Cobrar o custo por turno também ao ativar (desligar e ligar de novo cobra de novo)</label>
                        </div>
                        <div className="grimorio-form-campo grimorio-form-span-tudo">
                            <span className="grimorio-form-rotulo">Reutilização do golpe (sem custo)</span>
                            <div className="custo-turno-campo">
                                <select aria-label="Como o golpe é reutilizado" value={reutilizacaoPoder.modo} onChange={e => setReutilizacaoPoder({ ...reutilizacaoPoder, modo: e.target.value })} title="Depois do golpe, ele é rolado de novo SEM pagar o custo: por número de alvos atingidos ou por chance.">
                                    <option value="">Sem reutilização</option>
                                    <option value="porAlvos">Por nº de alvos atingidos</option>
                                    <option value="chance">Por chance a cada reuso</option>
                                </select>
                                {reutilizacaoPoder.modo === 'porAlvos' && (
                                    <>
                                        <input type="number" min="0" max="20" placeholder="1 alvo" aria-label="Reusos se atingir 1 alvo" value={reutilizacaoPoder.a1} onChange={e => setReutilizacaoPoder({ ...reutilizacaoPoder, a1: e.target.value })} title="Reusos se o golpe atingir 1 alvo (máx. 20)" />
                                        <input type="number" min="0" max="20" placeholder="2 alvos" aria-label="Reusos se atingir 2 alvos" value={reutilizacaoPoder.a2} onChange={e => setReutilizacaoPoder({ ...reutilizacaoPoder, a2: e.target.value })} title="Reusos se o golpe atingir 2 alvos (máx. 20)" />
                                        <input type="number" min="0" max="20" placeholder="3+ alvos" aria-label="Reusos se atingir 3 ou mais alvos" value={reutilizacaoPoder.a3} onChange={e => setReutilizacaoPoder({ ...reutilizacaoPoder, a3: e.target.value })} title="Reusos se o golpe atingir 3 ou mais alvos (máx. 20)" />
                                    </>
                                )}
                                {reutilizacaoPoder.modo === 'chance' && (
                                    <>
                                        <input type="number" min="1" max="100" placeholder="% chance" aria-label="Chance de cada reuso, em porcentagem" value={reutilizacaoPoder.chance} onChange={e => setReutilizacaoPoder({ ...reutilizacaoPoder, chance: e.target.value })} title="Chance (%) de cada reuso acontecer; a primeira falha encerra." />
                                        <input type="number" min="1" max="20" placeholder="máx." aria-label="Máximo de reusos" value={reutilizacaoPoder.max} onChange={e => setReutilizacaoPoder({ ...reutilizacaoPoder, max: e.target.value })} title="Máximo de reusos (até 20)" />
                                        <input type="text" maxLength={10} placeholder="dado extra (ex.: 5d4)" aria-label="Dado extra somado ao dano de cada reuso (opcional)" value={reutilizacaoPoder.extra} onChange={e => setReutilizacaoPoder({ ...reutilizacaoPoder, extra: e.target.value })} title="Opcional: dado somado ao dano de cada reuso." />
                                    </>
                                )}
                            </div>
                        </div>
                        <div className="grimorio-form-campo grimorio-form-span-tudo">
                            <span className="grimorio-form-rotulo">Escudo ao ligar</span>
                            <div className="escudo-poder-campo"><input type="text" maxLength={40} placeholder="Nome (ex.: Domo Gélido)" aria-label="Nome do escudo que o Poder cria ao ligar" value={escudoPoder.nome} onChange={e => setEscudoPoder({ ...escudoPoder, nome: e.target.value })} /><input type="number" min="0" placeholder="0" aria-label="Valor do escudo (vazio = sem escudo)" value={escudoPoder.valor} onChange={e => setEscudoPoder({ ...escudoPoder, valor: e.target.value })} title="Barreira criada ao ligar e removida ao desligar. Vazio ou 0 = sem escudo." /><select aria-label="Tipo do escudo" value={escudoPoder.tipo} onChange={e => setEscudoPoder({ ...escudoPoder, tipo: e.target.value })}>{TIPOS_ESCUDO.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select></div>
                        </div>
                        {abaAtual === 'forma' && (
                            <div className="grimorio-form-campo grimorio-form-campo-destaque fade-in">
                                <label className="grimorio-form-rotulo" title="Define até quanto de Poder liberado (Supressão) o personagem pode usar com esta Forma ativa sem acumular Fadiga. 100% = Forma dominada, nunca gera Fadiga por Poder.">🥋 Maestria (%)</label>
                                <input
                                    type="number" min="0" max="100" value={maestriaPoder} className="grimorio-form-num"
                                    onChange={e => { const v = parseFloat(e.target.value); setMaestriaPoder(isNaN(v) ? 0 : Math.min(100, Math.max(0, v))); }}
                                />
                            </div>
                        )}
                        {abaAtual === 'forma' && (
                            <div className="grimorio-form-campo grimorio-form-campo-alerta fade-in">
                                <label className="grimorio-form-rotulo" title="O quanto esta Forma pesa na Fadiga dinâmica quando usada ACIMA da própria Maestria. Padrão: 15.">😮‍💨 Fadiga por Uso</label>
                                <input
                                    type="number" min="0" value={fadigaPorUsoPoder} className="grimorio-form-num"
                                    onChange={e => { const v = parseFloat(e.target.value); setFadigaPorUsoPoder(isNaN(v) ? 0 : Math.max(0, v)); }}
                                />
                            </div>
                        )}
                        {usaMaestriaRequerida(abaAtual) && (
                            <div className="grimorio-form-campo grimorio-form-campo-destaque fade-in">
                                <label className="grimorio-form-rotulo" title={`O quanto o personagem já domina ESTE(A) ${sing} especificamente.`}>🎓 Maestria (%)</label>
                                <input
                                    type="number" min="0" max="100" value={maestriaPoder} className="grimorio-form-num"
                                    onChange={e => { const v = parseFloat(e.target.value); setMaestriaPoder(isNaN(v) ? 0 : Math.min(100, Math.max(0, v))); }}
                                />
                            </div>
                        )}
                        {usaMaestriaRequerida(abaAtual) && (
                            <div className="grimorio-form-campo grimorio-form-campo-alerta fade-in">
                                <label className="grimorio-form-rotulo" title={`Maestria mínima exigida pra usar este(a) ${sing} sem gerar Fadiga extra. 0 = sem requisito (padrão).`}>🎯 Maestria Requerida (%)</label>
                                <input
                                    type="number" min="0" max="100" value={maestriaRequeridaPoder} className="grimorio-form-num"
                                    onChange={e => { const v = parseFloat(e.target.value); setMaestriaRequeridaPoder(isNaN(v) ? 0 : Math.min(100, Math.max(0, v))); }}
                                />
                            </div>
                        )}
                        <label className="grimorio-form-campo grimorio-form-span-tudo fade-in" title="Organize suas Habilidades, Formas, Poderes e as demais categorias em pastas. Selecione uma existente ou digite um nome novo. Use / para criar subpastas: Taijutsu/Portões coloca a pasta Portões dentro de Taijutsu.">
                            <span className="grimorio-form-rotulo">🗂️ Pasta (Opc.) — use / para subpastas</span>
                            <input
                                type="text" list="pastas-formas-datalist" placeholder="Sem pasta  (ex.: Taijutsu/Portões)"
                                value={pastaPoder} onChange={e => setPastaPoder(e.target.value)}
                            />
                            <datalist id="pastas-formas-datalist">
                                {(pastasExistentes || []).map(nome => <option key={nome} value={nome} />)}
                            </datalist>
                        </label>
                    </div>

                    {/* 🪜 ESTÁGIOS: Portões Internos (1º ao 10º), Kaioken (sem limite)... numa técnica só */}
                    <div className={`estagios-editor${estagiosEditor.habilitado ? ' ligado' : ''}`}>
                        <label className="estagios-editor-ligar">
                            <input
                                type="checkbox"
                                checked={!!estagiosEditor.habilitado}
                                onChange={e => setEstagiosEditor({ habilitado: e.target.checked })}
                            />
                            🪜 Esta técnica tem Estágios <span className="estagios-editor-dica">(ex.: Portões Internos, Kaioken)</span>
                        </label>
                        {estagiosEditor.habilitado && (
                            <div className="fade-in">
                                <p className="estagios-editor-explica">
                                    Os <strong>Efeitos Matemáticos Ativos</strong> (seção Efeitos) valem para o 1º estágio. Cada estágio acima soma o crescimento sobre eles, e a Fadiga por turno no Mapa aumenta a cada estágio.
                                </p>
                                <div className="estagios-editor-campos">
                                    <label>
                                        <span>Nome do estágio</span>
                                        <input type="text" placeholder="Ex: Portão" value={estagiosEditor.rotulo} onChange={e => setEstagiosEditor({ rotulo: e.target.value })} />
                                    </label>
                                    <label title="0 = sem limite (ex.: Kaioken)">
                                        <span>Último estágio (0 = ∞)</span>
                                        <input type="number" min="0" value={estagiosEditor.maximo} onChange={e => setEstagiosEditor({ maximo: e.target.value })} />
                                    </label>
                                    <label title="Quanto dos efeitos do 1º estágio cada estágio acima soma. 100% = 2º dobra, 3º triplica.">
                                        <span>Crescimento por estágio (%)</span>
                                        <input type="number" min="0" value={estagiosEditor.crescimento} onChange={e => setEstagiosEditor({ crescimento: e.target.value })} />
                                    </label>
                                    <label title="Fadiga somada a cada início de turno no Mapa, multiplicada pelo estágio atual.">
                                        <span>😮‍💨 Fadiga por estágio (%/turno)</span>
                                        <input type="number" min="0" step="0.5" value={estagiosEditor.fadigaPorEstagio} onChange={e => setEstagiosEditor({ fadigaPorEstagio: e.target.value })} />
                                    </label>
                                </div>
                                <label className="estagios-editor-nomes">
                                    <span>Nome de cada estágio (opcional, um por linha)</span>
                                    <textarea
                                        placeholder={'Portão da Abertura\nPortão do Descanso\nPortão da Vida'}
                                        value={estagiosEditor.nomes}
                                        onChange={e => setEstagiosEditor({ nomes: e.target.value })}
                                    />
                                </label>
                                <EstagiosMarcosEditor
                                    estagiosEditor={estagiosEditor}
                                    setEstagiosEditor={setEstagiosEditor}
                                    efeitosBase={efeitosTemp}
                                    atributos={ATRIBUTOS_PODERES.filter(g => g !== GRUPO_REACOES && g !== GRUPO_IDENTIFICACAO && g !== GRUPO_AMPLIFICAR)}
                                    propriedades={PROPRIEDADE_OPTIONS}
                                />
                                <PreviaEstagios efeitosBase={efeitosTemp} estagiosEditor={estagiosEditor} />
                            </div>
                        )}
                    </div>
                </>
            ))}

            {/* Barra de ações fixa no rodapé do formulário: sempre à vista, mesmo com tudo aberto */}
            <div className="grimorio-form-acoes">
                <button type="button" className="btn-neon btn-green grimorio-btn grimorio-form-btn-gravar" onClick={salvarNovoPoder}>{poderEditandoId ? '✍️ Concluir Revisão' : `📜 Gravar no Grimório`}</button>
                {temAlgoPraCancelar && <button type="button" className="btn-neon grimorio-btn grimorio-form-btn-cancelar" onClick={cancelarEdicaoComConfirmacao}>Cancelar</button>}
            </div>
        </div>
    );
}

// 🗂️ Nome do "bucket" pra itens sem pasta atribuída — nunca colide com um nome de pasta real
// porque pastaPoder é sempre .trim()'ado antes de salvar (nunca fica só espaços).
const SEM_PASTA = NOME_SEM_PASTA;

// 🗂️ Plural com artigo de cada categoria, pro texto do prompt de renomear pasta (Pasta deixou de
// ser exclusiva de Forma — este texto não pode mais dizer "Formas" fixo quando quem está
// renomeando está na aba Habilidades ou Poderes).
const PLURAL_COM_ARTIGO = Object.fromEntries(CATEGORIAS_PODER.map(c => [c.id, c.pluralComArtigo]));

export function PoderesLista() {
    const ctx = usePoderesForm();
    const cenarioRacas = useStore(s => s.cenario);
    // 🛠️ Item que a Sexta-Feira acabou de montar: pisca e vem para o meio da tela (core/destaqueSexta.js).
    const destaqueSexta = useStore(s => s.destaqueSexta);
    // Dono da ficha exibida (no Grimório da Entidade do Mestre é o personagem mirado): alvo dos serviços de Raça.
    const nomeDono = ctx ? ctx.meuNome : '';
    // O Grimório da Entidade do Mestre mira personagens (por nome).
    const entidadeDono = useMemo(() => ({ id: nomeDono, nome: nomeDono }), [nomeDono]);
    // 📖 Seção aberta de cada cartão e habilidades de dentro abertas (core/grimorioCartao.js); só desta tela.
    const [abasDosCartoes, setAbasDosCartoes] = useState({});
    const [filhasAbertas, setFilhasAbertas] = useState({});
    const poderesDaFicha = ctx ? ctx.minhaFicha?.poderes : null;
    const arvoreFilhas = useMemo(() => arvoreDoGrimorio(poderesDaFicha), [poderesDaFicha]);
    // 🛠️ Destaque num item que mora dentro de outro cartão: abre a seção Habilidades de cada mãe e o cartão dele.
    const chaveDestaque = destaqueSexta && destaqueSexta.campo === 'poderes' ? `${destaqueSexta.id}@${destaqueSexta.em}` : '';
    useEffect(() => {
        if (!chaveDestaque || !destaqueSexta) return;
        const caminho = caminhoAteOItem(poderesDaFicha, destaqueSexta.id);
        if (!caminho.length) return;
        setAbasDosCartoes(a => ({ ...a, ...Object.fromEntries(caminho.map(m => [String(m.id), 'habilidades'])) }));
        const abrir = [...caminho.slice(1).map(m => String(m.id)), String(destaqueSexta.id)];
        setFilhasAbertas(f => ({ ...f, ...Object.fromEntries(abrir.map(k => [k, true])) }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chaveDestaque]);
    if (!ctx) return FALLBACK;
    const abrirAbaDoCartao = (id, aba) => setAbasDosCartoes(a => ({ ...a, [id]: aba }));
    const alternarFilha = (id) => setFilhasAbertas(f => ({ ...f, [id]: !f[id] }));
    const {
        abaAtual, itensFiltrados, poderPreparandoId, setPoderPreparandoId,
        setOverchargeAtivo, togglePoder, vincularAberto, setVincularAberto,
        vincularRef, minhaFicha, cenaAtivaId, armasEquipadas, vincularArmaAoPoder,
        editarPoder, deletarPoder, moverPoder, overchargeAtivo, curMana, curAura, curChakra,
        energiaElemental, danoBruto, dispararAtaque,
        salvarFormaPoder, deletarFormaPoder, ativarFormaPoder,
        renomearPastaForma, pastasAbertas, alternarPasta, definirPastasAbertas, mudarEstagioPoder, isMestre, alternarGatilhoMestre, alternarArmadoGatilho, forcarGatilhoMestre, definirRacasAcessoDoPoder, liberarRequisitosPoder
    } = ctx;
    // 🙈 Quem olha: o Grimório exibido é sempre o do dono (jogador) ou o da Entidade mirada pelo Mestre; Modo Jogador = visão de jogador.
    const viewerRaca = contextoDoViewer({ souDono: true, isMestre: !!isMestre });

    // 📂 Pastas NASCEM FECHADAS. As abertas ficam na store (provider), por categoria::caminho — sem isso, abrir "Combos"
    // na aba Habilidades também abriria uma pasta "Combos" de outra categoria que reusasse o mesmo nome.
    const alternarAberta = (caminho) => alternarPasta(chavePastaAberta(abaAtual, caminho));

    const sing = SINGULAR[abaAtual] || 'Poder/Habilidade';

    const renomearOuRemoverPasta = (nomeAtual) => {
        const plural = PLURAL_COM_ARTIGO[abaAtual] || 'os itens';
        const novo = window.prompt(`Renomear ou MOVER a pasta "${nomeAtual}" (as subpastas vão junto).\nUse / para subpastas — ex.: Taijutsu/Portões coloca "Portões" dentro de "Taijutsu".\nDeixe em branco pra remover a pasta: ${plural} e as subpastas dela sobem pra pasta-mãe (ou ficam em "${SEM_PASTA}"):`, nomeAtual);
        if (novo === null) return;
        // Escopado só à categoria atual (abaAtual) — renomear uma pasta na aba Habilidades nunca
        // deve afetar sem querer uma Forma/Poder que reusa o mesmo nome de pasta.
        renomearPastaForma(nomeAtual, novo, abaAtual);
    };

    const renderItem = (p, nivel = 0) => {
            if (!p) return null;
                    const isEquipped = p.ativa;
                    // 🔒 Habilidade de Raça bloqueada não liga (desligar sempre pode): botão desabilitado com o motivo no tooltip.
                    // 🙈 bloqueado/naoPodeLigar usam o dado real; selo e motivo exibidos saem mascarados quando o Domínio vem de Raça que o viewer não vê.
                    const bloqueioRaca = poderBloqueadoVisivel(cenarioRacas, minhaFicha, p, viewerRaca);
                    const revelaRaca = habilidadeRevelaRaca(cenarioRacas, minhaFicha, p, viewerRaca);
                    const escondeRaca = revelaRaca || (!isMestre && nomesRacasOcultas(cenarioRacas, minhaFicha, viewerRaca).length > 0);
                    const naoPodeLigar = bloqueioRaca.bloqueado && !isEquipped;
                    // Valores já no estágio atual (técnicas com Estágios — core/estagios.js).
                    const txtArr = escalarEfeitosPorEstagio(p.efeitos, p).map(e => {
                        if (!e) return '';
                        return resumirEfeitoParaCartao(e);
                    }).filter(Boolean);
                    
                    const pVertenteLower = (p.vertente || '').toLowerCase();
                    
                    const percBase = p.custoPercentual || 0;
                    const percDec = percBase / 100;
                    const manaUsada = Math.floor(curMana * percDec);
                    const auraUsada = Math.floor(curAura * percDec);
                    const chakraUsado = Math.floor(curChakra * percDec);
                    const energiaExtraida = manaUsada + auraUsada + chakraUsado;

                    const overDec = (percBase * 2) / 100;
                    const energiaOver = Math.floor(curMana * overDec) + Math.floor(curAura * overDec) + Math.floor(curChakra * overDec);

                    // 📖 Seções do cartão (core/grimorioCartao.js): todas ficam montadas, só a aberta aparece (CSS).
                    const chaveCartao = String(p.id);
                    const abaCartao = abasDosCartoes[chaveCartao] || ABA_CARTAO_PADRAO;
                    const filhas = (arvoreFilhas.maes.get(chaveCartao) || []);
                    const nFormas = (p.formas || []).length;
                    const contagemAba = { habilidades: filhas.length, dominio: nFormas };
                    const destacado = ehDestaque(destaqueSexta, 'poderes', p.id);
                    const categoriaInfo = CATEGORIAS_PODER.find(c => c.id === idCategoriaPoder(p.categoria));
                    const selosTopo = [
                        descreverUsos(minhaFicha, p, cenaAtivaId) && { k: 'usos', cls: 'usos-poder-selo', t: `🔁 ${descreverUsos(minhaFicha, p, cenaAtivaId)}`, title: 'Usos restantes desta técnica' },
                        descreverCustoPorTurno(p) && { k: 'turno', cls: 'custo-turno-selo', t: `🔋 ${descreverCustoPorTurno(p)}`, title: 'Energia cobrada no início de cada turno enquanto ligada' },
                        descreverReutilizacao(p.reutilizacao) && { k: 'reuso', cls: 'custo-turno-selo', t: `🔁 ${descreverReutilizacao(p.reutilizacao)}`, title: 'Depois do golpe, ele é rolado de novo sem custo' },
                        descreverRecarga(p) && { k: 'recarga', cls: `recarga-poder-selo${p.recargaRestante > 0 ? ' em-recarga' : ''}`, t: descreverRecarga(p), title: 'Recarga em turnos antes de ligar de novo' },
                        descreverAura(p) && { k: 'aura', cls: 'grimorio-selo', t: `🌩️ ${descreverAura(p)}`, title: 'Ligada, age em quem começar o turno dentro da área' },
                        normalizarTipoInstinto(p.tipoInstinto) && { k: 'tipoInstinto', cls: 'grimorio-selo', t: `🌌 Instinto ${nomeDoInstinto(p.tipoInstinto)}`, title: 'O app reconhece este item como um Instinto' },
                        normalizarGrupoExclusivo(p.grupoExclusivo) && p.uso !== 'direto' && { k: 'grupoExclusivo', cls: 'grimorio-selo', t: `🔀 ${normalizarGrupoExclusivo(p.grupoExclusivo)}`, title: 'Só um deste grupo fica ligado por vez' },
                        descreverTesteAtivar(p) && { k: 'testeAtivar', cls: 'grimorio-selo', t: `🎲 ${descreverTesteAtivar(p)}`, title: 'Rolagem feita ao clicar em Ligar; se falhar, não liga' },
                        descreverBloqueioDepois(p) && { k: 'bloqueio', cls: 'grimorio-selo', t: `⛔ ${descreverBloqueioDepois(p)}`, title: 'O que fica bloqueado quando esta habilidade desliga' },
                        descreverOrigem(p.origem) && { k: 'origem', cls: 'origem-poder-selo', t: descreverOrigem(p.origem), title: 'Origem do poder (informativa)' },
                        itemAnulado(minhaFicha, 'poderes', p.id) && { k: 'anulada', cls: 'grimorio-selo gp-selo-anulado', t: '🚫 Anulada até o próximo turno', title: 'Alguém anulou esta habilidade: não liga nem conta até o próximo turno' },
                        (p.marcas || []).includes('selo') && { k: 'selo', cls: 'grimorio-selo', t: '🔏 Selo', title: 'Golpe com marca Selo: atinge quem só cai com selos' },
                    ].filter(Boolean);

                    const botaoPrincipal = p.uso === 'direto' ? <UsoDiretoUsar poder={p} /> : (
                        <button
                            type="button"
                            className={`btn-neon grimorio-btn${isEquipped ? ' btn-green' : ''}`}
                            aria-pressed={!!isEquipped}
                            disabled={naoPodeLigar}
                            title={naoPodeLigar ? `${bloqueioRaca.selo}: ${bloqueioRaca.motivo}` : undefined}
                            onClick={() => togglePoder(p.id)}
                        >
                            {p.uso === 'ataque' ? (isEquipped ? '⚔️ NO PRÓXIMO GOLPE' : '⚔️ Usar no golpe')
                                : p.uso === 'infusao' ? (isEquipped ? '✨ INFUNDIDA' : '✨ Infundir')
                                    : (isEquipped ? '★ ATIVADA' : 'Desativada')}
                        </button>
                    );

                    return (
                        <article key={p.id} className={`grimorio-poder gp-card${isEquipped ? ' ativo' : ''}${destacado ? ' destaque-sexta' : ''}${nivel > 0 ? ' gp-card--dentro' : ''}`}
                            ref={destacado ? rolarAteODestaque : undefined} aria-label={p.nome || 'Poder'}>

                            {/* ── Cabeçalho: retrato, nome e selos; o botão de ligar/usar sempre à mão ── */}
                            <header className="gp-cab">
                                {nivel === 0 && <AlcaArrastarPoder poder={p} />}
                                {p.imagemUrl && <img className="grimorio-poder-img" src={p.imagemUrl} alt="" loading="lazy" />}
                                <div className="gp-cab-texto">
                                    <h3 className="gp-nome">
                                        {/* Dentro de outro cartão o nome já está na linha da habilidade: aqui ficam só os selos. */}
                                        {nivel === 0 && <>{p.nome || 'Poder'}{' '}</>}
                                        {nivel === 0 && categoriaInfo && <span className="grimorio-selo gp-selo-categoria">{categoriaInfo.icone} {categoriaInfo.singular}</span>}
                                        {p.vertente && (
                                            <span className="grimorio-selo">
                                                {pVertenteLower.includes('elemental') ? `🌪️ ELEMENTAL: ${p.elemento || '?'}` : p.vertente.toUpperCase()}
                                            </span>
                                        )}
                                        {(p.categoria || '').toLowerCase() === 'forma' && (parseFloat(p.maestria) || 0) > 0 && (
                                            <span className="grimorio-selo grimorio-selo--sucesso" title="Livre de Fadiga por Poder até este tanto de Supressão liberada, enquanto esta Forma estiver ativa">
                                                🥋 {Math.min(100, Math.max(0, parseFloat(p.maestria) || 0))}% MAESTRIA
                                            </span>
                                        )}
                                        {(p.categoria || '').toLowerCase() === 'forma' && (
                                            <span className="grimorio-selo grimorio-selo--aviso" title="Peso de Fadiga gerado por uso acima da Maestria">
                                                😮‍💨 {p.fadigaPorUso !== undefined ? p.fadigaPorUso : 15} FADIGA/USO
                                            </span>
                                        )}
                                    </h3>
                                    {(selosTopo.length > 0 || p.uso === 'ataque' || p.uso === 'infusao') && (
                                        <div className="gp-selos">
                                            {(p.uso === 'ataque' || p.uso === 'infusao') && (
                                                <span className="uso-habilidade-selo" title="Desliga sozinha quando o golpe termina">
                                                    {p.uso === 'ataque' ? '⚔️ Ataque: vale 1 golpe' : '✨ Infusão: Ação Bônus, vale 1 golpe'}
                                                </span>
                                            )}
                                            {selosTopo.map(x => <span key={x.k} className={x.cls} title={x.title}>{x.t}</span>)}
                                        </div>
                                    )}
                                </div>
                                <div className="gp-cab-acoes">
                                    {botaoPrincipal}
                                    <button
                                        type="button"
                                        className={`btn-neon grimorio-btn grimorio-btn--sm${poderPreparandoId === p.id ? ' btn-blue' : ''}`}
                                        aria-pressed={poderPreparandoId === p.id}
                                        onClick={() => {
                                            if (poderPreparandoId === p.id) { setPoderPreparandoId(null); }
                                            else { setPoderPreparandoId(p.id); setOverchargeAtivo(false); }
                                        }}
                                    >
                                        ⚔️ PREPARAR AÇÃO
                                    </button>
                                </div>
                            </header>

                            <EstagioControle poder={p} onMudar={mudarEstagioPoder} />

                            {/* 🌳 Origem, derivadas e requisitos (core/requisitosHabilidade.js) */}
                            <RequisitosNoCartao item={p} tipo="poder" ficha={minhaFicha} isMestre={!!isMestre} aoLiberar={liberarRequisitosPoder} />

                            <FusaoNoCartao poder={p} />

                            {/* 🔢 Contadores deste poder: nome, valor/máx e −/+ */}
                            <ContadoresNoCartao poder={p} />

                            {p.descricao && (
                                <p className="gp-descricao">"{p.descricao}"</p>
                            )}

                            {/* ── Seções do cartão ── */}
                            <div className="gp-abas" role="group" aria-label={`Seções de ${p.nome || 'Poder'}`}>
                                {ABAS_CARTAO.map(a => (
                                    <button key={a.id} type="button" aria-pressed={abaCartao === a.id}
                                        className={`gp-aba${abaCartao === a.id ? ' ativa' : ''}`}
                                        onClick={() => abrirAbaDoCartao(chaveCartao, a.id)}>
                                        <span aria-hidden="true">{a.icone}</span> {a.rotulo}{contagemAba[a.id] ? <span className="gp-aba-conta">{contagemAba[a.id]}</span> : null}
                                    </button>
                                ))}
                            </div>

                            {/* CAIXA DE DISPARO (aparece em qualquer seção enquanto a ação está preparada) */}
                            {poderPreparandoId === p.id && (
                                <div className="fade-in grimorio-disparo">
                                    <h4 style={{ margin: '0 0 10px 0', opacity: 0.9 }}>⚙️ Central de Disparo: {p.nome}</h4>

                                    {pVertenteLower.includes('elemental') ? (
                                        <div style={{ borderLeft: '3px solid currentColor', paddingLeft: '10px', marginBottom: '15px' }}>
                                            <p style={{ margin: '0 0 5px 0', fontWeight: 'bold' }}>🌪️ RESSONÂNCIA ELEMENTAL</p>
                                            <p style={{ fontSize: '0.85em', margin: 0, opacity: 0.8 }}>
                                                A Força da Natureza funde {p.custoPercentual}% das suas energias.<br/>
                                                <span>Mana ({manaUsada})</span> + <span>Aura ({auraUsada})</span> + <span>Chakra ({chakraUsado})</span><br/>
                                                <strong>Poder Bruto Extraído: <span>+{energiaExtraida}</span> de Dano.</strong><br/>
                                                Custo Cobrado na Ficha: <strong>ZERO (Gratuito)</strong>.
                                            </p>

                                            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '10px', cursor: 'pointer', background: overchargeAtivo ? 'rgba(0,0,0,0.1)' : 'transparent', padding: '10px', border: '1px dashed currentColor', opacity: overchargeAtivo ? 1 : 0.6 }}>
                                                <input type="checkbox" checked={overchargeAtivo} onChange={e => setOverchargeAtivo(e.target.checked)} style={{ transform: 'scale(1.3)' }} />
                                                <div>
                                                    <div style={{ fontWeight: 'bold' }}>🔥 MODO OVERCHARGE (Queimar Motor)</div>
                                                    <div style={{ fontSize: '0.8em' }}>
                                                        Dobra a energia extraída (<strong>+{energiaOver}</strong> Dano Bruto)! <br/>
                                                        ⚠️ Mas você <strong>pagará {percBase * 2}%</strong> da sua Mana, Aura e Chakra atuais como custo!
                                                    </div>
                                                </div>
                                            </label>
                                        </div>
                                    ) : pVertenteLower.includes('acumulativo') ? (
                                        <div style={{ borderLeft: '3px solid currentColor', paddingLeft: '10px', marginBottom: '15px', opacity: 0.8 }}>
                                            <p style={{ margin: '0 0 5px 0', fontWeight: 'bold' }}>📈 TÉCNICA ACUMULATIVA</p>
                                            <p style={{ fontSize: '0.85em', margin: 0 }}>
                                                Cresce com o tempo: use os Stacks por Turno (Ficha › Classificação › Marcadores & Adaptação).<br/>
                                                Custo Padrão: <strong>{p.custoPercentual}% das Energias</strong>. <br/>
                                            </p>
                                        </div>
                                    ) : (
                                        <div style={{ borderLeft: '3px solid currentColor', paddingLeft: '10px', marginBottom: '15px', opacity: 0.8 }}>
                                            <p style={{ margin: '0 0 5px 0', fontWeight: 'bold' }}>🎯 Disparo Padrão</p>
                                            <p style={{ fontSize: '0.85em', margin: 0 }}>
                                                Custo: <strong>{p.custoPercentual}% das Energias</strong>. <br/>
                                                Dano Base dos Dados: {p.dadosQtd}d{p.dadosFaces} + Dano Bruto ({danoBruto})
                                            </p>
                                        </div>
                                    )}

                                    {(() => { const idCat = idCategoriaPoder(p.categoria); return !!idCat && usaMaestriaRequerida(idCat); })() && (parseFloat(p.maestriaRequerida) || 0) > 0 && (
                                        (() => {
                                            const maestriaAtual = parseFloat(p.maestria) || 0;
                                            const req = parseFloat(p.maestriaRequerida) || 0;
                                            const suficiente = maestriaAtual >= req;
                                            return (
                                                <div className={`grimorio-maestria ${suficiente ? 'grimorio-maestria--ok' : 'grimorio-maestria--falta'}`}>
                                                    <p style={{ margin: 0, fontSize: '0.85em', fontWeight: 'bold' }}>
                                                        🎓 Maestria: {maestriaAtual}% / {req}% requerida
                                                        {suficiente ? ' — dominada, sem Fadiga extra.' : ' — abaixo do requisito, gera Fadiga extra ao usar.'}
                                                    </p>
                                                </div>
                                            );
                                        })()
                                    )}

                                    <button
                                        type="button"
                                        className={`btn-neon grimorio-btn grimorio-btn--disparo${overchargeAtivo ? ' btn-red' : ''}`}
                                        onClick={() => dispararAtaque(p)}
                                    >
                                        {overchargeAtivo ? '💥 DISPARAR OVERCHARGE FATAL!' : '⚔️ EXECUTAR HABILIDADE'}
                                    </button>
                                </div>
                            )}

                            {/* 📋 RESUMO: ficha técnica, gatilhos, Raça e DNA */}
                            <section className={`gp-painel${abaCartao === 'resumo' ? '' : ' gp-painel--oculto'}`} aria-label="Resumo">
                                {/* 📋 Ficha técnica (core/fichaTecnica.js): Dano, Custo, Alcance… em blocos; efeitos em etiquetas; a regra em texto no fim. */}
                                <FichaTecnica
                                    blocos={blocosDoPoder(p)}
                                    efeitos={txtArr}
                                    passivos={(p.efeitosPassivos || []).map(e => (e ? resumirEfeitoParaCartao(e) : '')).filter(Boolean)}
                                    estados={etiquetasDeEstados(p.aplicaEstados)}
                                    regra={p.notasIA || ''}
                                />

                                {p.elementosAfetados && (
                                    <p className="gp-linha-info">🌊 Consome/Afeta: {p.elementosAfetados}</p>
                                )}

                                {gatilhosDoCartao(p).length > 0 && (
                                    <div className="gatilhos-poder-lista">
                                        {gatilhosDoCartao(p).map(({ g, formaId, configId }) => (
                                            <div key={(formaId ? formaId + ":" + (configId || "") + ":" : "") + g.id} className={"gatilho-poder-linha" + (g.mestreDesligou ? ' desligado-mestre' : '')}>
                                                <span>🔔 {descreverGatilho(g, { contadores: minhaFicha?.contadores, poderes: minhaFicha?.poderes, followUps: followUpsDaFicha(minhaFicha) })}{g.mestreDesligou ? ' (desligado pelo Mestre)' : ''}</span>
                                                {g.modo === 'opcional' && <button type="button" className={"btn-neon btn-gatilho-armado" + (g.armado !== true ? ' desarmado' : '')} aria-pressed={g.armado === true} onClick={() => alternarArmadoGatilho(p.id, g.id, formaId, configId)} title="Opcional: só dispara armado. O dono e o Mestre podem alternar.">{g.armado !== true ? '🔕 Desarmado' : '🔔 Armado'}</button>}
                                                {isMestre && <button type="button" className="btn-neon" onClick={() => forcarGatilhoMestre(p.id, g.id, formaId, configId)} title="Executa as ações agora, ignorando condições e limite (só o Mestre)">Forçar disparo</button>}
                                                {isMestre && <button type="button" className="btn-neon" onClick={() => alternarGatilhoMestre(p.id, g.id, formaId, configId)} title="Liga ou desliga este gatilho (só o Mestre)">{g.mestreDesligou ? 'Religar' : 'Desligar'}</button>}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {ehHabilidadeDeRaca(p) && (
                                    <div className="habilidade-raca-bloco">
                                        <div className="habilidade-raca-selos">
                                            {poderRacaIncompativel(cenarioRacas, minhaFicha, p) && (
                                                <span className="habilidade-raca-selo habilidade-raca-selo--incompativel" title={escondeRaca ? 'A Raça atual do personagem não tem acesso a esta habilidade. Ele não a perde; só fica sinalizada.' : `A Raça atual do personagem não tem acesso a esta habilidade (Raças com acesso: ${racasComAcessoTexto(cenarioRacas, p)}). Ele não a perde; só fica sinalizada.`}>{SELO_RACA_INCOMPATIVEL}</span>
                                            )}
                                            {bloqueioRaca.bloqueado && <span className="habilidade-raca-selo habilidade-raca-selo--incompativel" title={bloqueioRaca.motivo}>{bloqueioRaca.selo}</span>}
                                            {p.racaExcecao === true && <span className="habilidade-raca-selo habilidade-raca-selo--excecao" title="O Mestre concedeu esta habilidade mesmo sem a Raça ter acesso">Exceção do Mestre</span>}
                                            {isMestre && <span className="habilidade-raca-contagem">{contarRacasComAcesso(cenarioRacas, p)} raça(s) com acesso</span>}
                                            {isMestre && habilidadeComRacaOcultaDoJogador(cenarioRacas, minhaFicha, p) && <span className="habilidade-raca-selo habilidade-raca-selo--oculta" title="O acesso desta habilidade passa por uma Raça que o jogador não vê (Secreta).">{AVISO_RACA_OCULTA_MESTRE}</span>}
                                        </div>
                                        <RacasAcessoCampo poder={p} cenario={cenarioRacas} podeEditar={!!isMestre} ocultar={revelaRaca} aoMudar={(ids) => definirRacasAcessoDoPoder(p.id, ids)} />
                                        <DominioHabilidadeRaca poder={p} ficha={minhaFicha} cenario={cenarioRacas} entidade={entidadeDono} isMestre={!!isMestre} viewer={viewerRaca} />
                                    </div>
                                )}

                                {/* 🧬 Manipulação de DNA: interruptor do Mestre (qualquer categoria) / selo discreto para o jogador */}
                                <DnaDoPoder poder={p} entidade={entidadeDono} isMestre={!!isMestre} />
                            </section>

                            {/* 🧩 HABILIDADES DE DENTRO: as que nascem deste item, cada uma com o próprio Usar; abrir mostra o cartão dela */}
                            <section className={`gp-painel${abaCartao === 'habilidades' ? '' : ' gp-painel--oculto'}`} aria-label="Habilidades de dentro">
                                {filhas.length > 0 ? (
                                    <ul className="gp-filhas">
                                        {filhas.map((f) => {
                                            const chaveFilha = String(f.id);
                                            const aberta = !!filhasAbertas[chaveFilha];
                                            const passiva = f.uso === 'direto' && f.direto && f.direto.passiva === true;
                                            return (
                                                <li key={chaveFilha} className={`gp-filha${aberta ? ' aberta' : ''}${f.ativa ? ' ativo' : ''}${ehDestaque(destaqueSexta, 'poderes', f.id) ? ' destaque-sexta' : ''}`}>
                                                    <div className="gp-filha-linha">
                                                        <button type="button" className="gp-filha-nome" aria-expanded={aberta} onClick={() => alternarFilha(chaveFilha)} title={aberta ? 'Fechar o cartão desta habilidade' : 'Abrir o cartão desta habilidade (efeitos, editar, Rasgar…)'}>
                                                            <span aria-hidden="true">{aberta ? '▾' : '▸'}</span> {f.nome || 'Habilidade'}
                                                        </button>
                                                        <span className="gp-filha-resumo">{resumoDaFilha(minhaFicha, f, cenaAtivaId)}</span>
                                                        {!aberta && (f.uso === 'direto'
                                                            ? (!passiva && <span className="gp-filha-usar"><UsoDiretoUsar poder={f} /></span>)
                                                            : (() => {
                                                                const bloqueioFilha = poderBloqueadoVisivel(cenarioRacas, minhaFicha, f, viewerRaca);
                                                                const travada = bloqueioFilha.bloqueado && !f.ativa;
                                                                const rotulo = f.uso === 'ataque' ? (f.ativa ? '⚔️ No próximo golpe' : '⚔️ Usar no golpe')
                                                                    : f.uso === 'infusao' ? (f.ativa ? '✨ Infundida' : '✨ Infundir') : (f.ativa ? '★ Ligada' : 'Ligar');
                                                                return <button type="button" className={`btn-neon grimorio-btn grimorio-btn--sm${f.ativa ? ' btn-green' : ''}`} aria-pressed={!!f.ativa} disabled={travada} title={travada ? `${bloqueioFilha.selo}: ${bloqueioFilha.motivo}` : undefined} onClick={() => togglePoder(f.id)}>{rotulo}</button>;
                                                            })())}
                                                    </div>
                                                    {!aberta && f.descricao && <p className="gp-filha-desc">{f.descricao}</p>}
                                                    {/* A árvore não tem ciclos (core/grimorioCartao.js): o cartão de dentro abre em qualquer nível. */}
                                                    {aberta && renderItem(f, nivel + 1)}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : (
                                    <p className="gp-vazio">Nenhuma habilidade dentro deste item ainda.</p>
                                )}
                                <HabilidadesDoPoder poderId={p.id} />
                            </section>

                            {/* ⚔️ COMBATE: como executa, tipos de dano, Genjutsu, estados, suporte, ao acertar e uso direto */}
                            <section className={`gp-painel${abaCartao === 'combate' ? '' : ' gp-painel--oculto'}`} aria-label="Combate">
                                <UsoDiretoEditor poder={p} />
                                <DescricoesAtaqueEditor colecao="poderes" itemId={p.id} />
                                <TiposDanoEditor colecao="poderes" itemId={p.id} />
                                <MarcasEditor colecao="poderes" itemId={p.id} />
                                <DadoPorAlvoEditor colecao="poderes" itemId={p.id} />
                                <SeBloqueadoEditor colecao="poderes" itemId={p.id} />
                                <DadoPorCustoEditor colecao="poderes" itemId={p.id} />
                                <TesteAtivarEditor itemId={p.id} />
                                <BloqueioDepoisEditor itemId={p.id} />
                                <GenjutsuEditor colecao="poderes" itemId={p.id} />
                                <EstadosGolpeEditor colecao="poderes" itemId={p.id} comReflexo />
                                <SuporteEditor colecao="poderes" itemId={p.id} />
                                <AoAcertarEditor colecao="poderes" itemId={p.id} />
                            </section>

                            {/* 🌀 DOMÍNIO & FORMAS */}
                            <section className={`gp-painel${abaCartao === 'dominio' ? '' : ' gp-painel--oculto'}`} aria-label="Domínio e Formas">
                                {/* 🌀 Expansão de Domínio: tipo, área e efeitos nos inimigos */}
                                <ExpansaoDominioEditor poder={p} />
                                {/* 🛡️ Domínio Simples: área pequena em volta do usuário */}
                                <DominioSimplesEditor poder={p} />
                                {/* 🌩️ Aura que age em quem começa o turno perto do usuário */}
                                <AuraTurnoEditor poder={p} />
                                {/* 🔀 Itens do mesmo grupo não ficam ligados juntos (Espíritos, Posturas) */}
                                <GrupoExclusivoEditor poder={p} />
                                <InstintoEditor poder={p} />
                                {/* O editor de formas também mora no Grimório e herda os tokens do tema. */}
                                <FormasEditor
                                    comGenjutsu
                                    formas={p.formas || []}
                                    formaAtivaId={p.formaAtivaId || null}
                                    configAtivaId={p.configAtivaId || null}
                                    onSalvarForma={(forma) => salvarFormaPoder(p.id, forma)}
                                    onDeletarForma={(formaId) => deletarFormaPoder(p.id, formaId)}
                                    onAtivarForma={(formaId, configId) => ativarFormaPoder(p.id, formaId, configId)}
                                />
                            </section>

                            {/* ⚙️ GERENCIAR: arma, reescrever, rasgar, ensinar e biblioteca */}
                            <section className={`gp-painel gp-gerenciar${abaCartao === 'gerenciar' ? '' : ' gp-painel--oculto'}`} aria-label="Gerenciar">
                                <div style={{ position: 'relative' }} ref={vincularAberto === p.id ? vincularRef : null}>
                                    <button
                                        type="button"
                                        className={`btn-neon grimorio-btn grimorio-btn--sm${p.armaVinculada ? ' btn-gold' : ''}`}
                                        aria-expanded={vincularAberto === p.id}
                                        onClick={() => setVincularAberto(vincularAberto === p.id ? null : p.id)}
                                    >
                                        {p.armaVinculada ? `🔗 ${((minhaFicha?.inventario || []).find(i => String(i.id) === String(p.armaVinculada))?.nome) || 'Arma'}` : 'Vincular a Arma'}
                                    </button>
                                    {vincularAberto === p.id && (
                                        <div className="grimorio-vincular-menu">
                                            <button type="button" className="grimorio-vincular-item" onClick={() => vincularArmaAoPoder(p.id, '')}>
                                                Nenhuma (Livre)
                                            </button>
                                            {armasEquipadas.map(arma => (
                                                <button key={arma.id} type="button" className={`grimorio-vincular-item${String(p.armaVinculada) === String(arma.id) ? ' ativo' : ''}`} onClick={() => vincularArmaAoPoder(p.id, String(arma.id))}>
                                                    ⚔️ {arma.nome}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="grimorio-poder-acoes-linha">
                                    <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={() => editarPoder(p.id)}>Reescrever</button>
                                    <button type="button" className="btn-neon btn-red grimorio-btn grimorio-btn--sm" onClick={() => deletarPoder(p.id)}>Rasgar</button>
                                </div>
                                {nivel === 0 && <MoverPoderGerenciar poder={p} />}
                                <EnsinarBotao tipo="poder" item={p} />
                                {isMestre && ehHabilidadeDeRaca(p) && <PublicarNaBiblioteca poder={p} />}
                            </section>
                        </article>
            );
    };

    // 🗂️ A aba "🎭 Formas" SEMPRE agrupa por pasta (comportamento original, preservado — quem
    // nunca usou pasta nas Formas continua vendo o bucket único "📁 Sem Pasta"). Habilidades e
    // Poderes, que só ganharam Pasta agora, só entram em modo agrupado se ALGUM item da aba já
    // tiver uma pasta atribuída — senão continuam em lista simples, sem um "📁 Sem Pasta" boiando
    // sozinho pra quem nunca usou pastas nessas duas categorias.
    // 🗂️ Pastas aninhadas (core/pastas.js): "Taijutsu/Portões" é a pasta Portões dentro de Taijutsu.
    // 🧩 Quem nasce de outro item mora no cartão dele (seção Habilidades), não solto na lista da categoria.
    const itensSoltos = itensFiltrados.filter(p => p && !arvoreFilhas.aninhados.has(String(p.id)));
    let arvore = null;
    if (abaAtual === 'forma' || itensSoltos.some(p => p && segmentosPasta(p.pasta).length > 0)) {
        arvore = construirArvorePastas(itensSoltos);
    }

    const renderPasta = (no, nivel) => {
        const aberta = !!pastasAbertas[chavePastaAberta(abaAtual, no.caminho)];
        const ehSemPasta = no.caminho === SEM_PASTA && nivel === 0 && no.semPastaVirtual;
        return (
            // 📦 Soltar um cartão na pasta (cabeçalho ou dentro dela): vai para esta categoria e esta pasta ("Sem Pasta" tira da pasta).
            // Fechada, a pasta abre se o cartão ficar parado em cima (para soltar numa subpasta).
            <AlvoSoltarPoder key={no.caminho} className={nivel > 0 ? 'pasta-no pasta-no--sub' : 'pasta-no'}
                aoSoltar={(id) => moverPoder && moverPoder(id, { categoria: abaAtual, pasta: ehSemPasta ? '' : no.caminho }, { abrir: false })}
                aoDemorar={aberta ? undefined : () => alternarAberta(no.caminho)}>
                <div className="grimorio-pasta-cab">
                    <button type="button" className="grimorio-pasta-toggle" aria-expanded={aberta} onClick={() => alternarAberta(no.caminho)}>
                        <span aria-hidden="true">{aberta ? '▼' : '▶'}</span> 📁 {no.nome} <span className="grimorio-pasta-total">({no.total})</span>
                    </button>
                    {!ehSemPasta && (
                        <button type="button" className="grimorio-pasta-renomear" onClick={() => renomearOuRemoverPasta(no.caminho)} title="Renomear, mover (use /) ou remover esta pasta">
                            ✎ Renomear/Remover
                        </button>
                    )}
                </div>
                {aberta && (
                    <>
                        {no.itens.map(p => renderItem(p))}
                        {no.filhos.map(f => renderPasta(f, nivel + 1))}
                    </>
                )}
            </AlvoSoltarPoder>
        );
    };

    // Todas as pastas da árvore (e o balde "Sem Pasta"): alimenta "Expandir tudo" / "Recolher tudo".
    const chavesTodasPastas = [];
    if (arvore) {
        const coletar = (no) => { chavesTodasPastas.push(chavePastaAberta(abaAtual, no.caminho)); no.filhos.forEach(coletar); };
        arvore.pastas.forEach(coletar);
        if (arvore.semPasta.length > 0) chavesTodasPastas.push(chavePastaAberta(abaAtual, SEM_PASTA));
    }

    return (
        // 📦 Soltar um cartão na lista (fora de uma pasta): vai para esta categoria; a pasta segue core/moverPoder.js.
        <AlvoSoltarPoder className="grimorio-lista" aoSoltar={(id) => moverPoder && moverPoder(id, { categoria: abaAtual }, { abrir: false })}>
            <RascunhoSexta campo="poderes" />
            {/* 🔀 Juntar Formas e Poderes num só (core/fusao.js) */}
            <FusaoPainel />
            {/* 🏋️ Treinos ao longo da história (core/treino.js) */}
            <TreinosPainel />
            {abaAtual === 'habilidadeRaca' && <ResumoDominioRacial cenario={cenarioRacas} ficha={minhaFicha} viewer={viewerRaca} />}
            {abaAtual === 'habilidadeRaca' && <DisponiveisBiblioteca cenario={cenarioRacas} ficha={minhaFicha} entidade={entidadeDono} isMestre={!!isMestre} viewer={viewerRaca} />}
            {itensSoltos.length === 0 ? (
                abaAtual === 'habilidadeRaca'
                    ? <p className="grimorio-vazio habilidade-raca-vazio">Nenhuma Habilidade de Raça ainda. O Mestre concede Habilidades de Raça compatíveis com a sua Raça.</p>
                    : <p className="grimorio-vazio">Nenhum registo deste tipo na sua alma.</p>
            ) : arvore ? (
                <>
                    <div className="grimorio-pastas-acoes">
                        <button type="button" className="btn-neon grimorio-btn-mini" onClick={() => definirPastasAbertas(chavesTodasPastas, true)}>📂 Expandir tudo</button>
                        <button type="button" className="btn-neon grimorio-btn-mini" onClick={() => definirPastasAbertas(chavesTodasPastas, false)}>📁 Recolher tudo</button>
                    </div>
                    {arvore.pastas.map(no => renderPasta(no, 0))}
                    {arvore.semPasta.length > 0 && renderPasta({ nome: SEM_PASTA, caminho: SEM_PASTA, itens: arvore.semPasta, filhos: [], total: arvore.semPasta.length, semPastaVirtual: true }, 0)}
                </>
            ) : (
                itensSoltos.map(p => renderItem(p))
            )}
        </AlvoSoltarPoder>
    );
}

export function PoderesAuditoria() {
    const ctx = usePoderesForm();
    if (!ctx) return FALLBACK;
    const { relatorioAuditoria } = ctx;

    return (
        <div className="grimorio-auditoria">
            <h3 className="grimorio-auditoria-titulo">🔍 Auditoria de Combos Globais (Automático)</h3>
            <div style={{ fontSize: '0.9em', opacity: 0.9 }}>
                {relatorioAuditoria || <span style={{ opacity: 0.6, fontStyle: 'italic' }}>Nenhum efeito passivo ativo computado.</span>}
            </div>
        </div>
    );
}

// Há algo escrito no formulário (nome, descrição, efeitos — digitado, importado ou vindo da Sexta-Feira)? Aí ele não se esconde.
function temRascunhoNaTela(ctx) {
    return !!(String(ctx.nomePoder || '').trim() || String(ctx.descricaoPoder || '').trim()
        || (ctx.efeitosTemp || []).length || (ctx.efeitosTempPassivos || []).length);
}

export function PoderesAreaCentral() {
    const ctx = usePoderesForm();
    const uid = useId();
    const idBase = `poderes-cat-${uid}`;
    const abaAtual = ctx ? ctx.abaAtual : 'habilidade';
    return (
        <div style={{ width: '100%' }}>
            <PoderesNavegacaoLivro idBase={idBase} />
            <div id={`${idBase}-painel`} role="tabpanel" aria-labelledby={`${idBase}-aba-${abaAtual}`}>
                <ModoLogia />
                <EnsinamentosRecebidos tipo="poder" />
                <PoderesImportadorIA />
                <ModelosPoderAssistente />
                {/* ➕ Com itens na lista, o formulário fica recolhido: o que já existe (e o que a Sexta criou) vem primeiro. */}
                <FormularioRecolhivel
                    rotulo={`Criar ${(SINGULAR[abaAtual] || 'Poder/Habilidade').toLowerCase()}`}
                    forcarAberto={!ctx || !(ctx.itensFiltrados || []).length || temRascunhoNaTela(ctx)}
                    editando={!!(ctx && ctx.poderEditandoId)}
                >
                    <PoderesFormEditor />
                </FormularioRecolhivel>
                <PoderesLista />
                <PoderesAuditoria />
            </div>
        </div>
    );
}