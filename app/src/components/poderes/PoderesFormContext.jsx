import { motivoItemAnulado } from '../../core/anulacao';
import { rolarTesteAtivar, registrarFalhaAoAtivar } from '../../core/testeAtivar';
import { iniciarBloqueioDepois, motivoCustosBloqueados, textoBloqueioIniciado } from '../../core/bloqueioDepois';
import { itemDeFora } from '../../core/grimorioCartao';
import { normalizarTipoAcao } from '../../core/acoesTecnica';
import { CATEGORIAS_PODER, categoriasVisiveisNaFicha, categoriaDoPoderFicha, idCategoriaPoder, usaMaestriaRequerida } from '../../core/categoriasPoder';
import { confirmarExcecaoRaca } from '../shared/ConfirmarExcecaoRaca';
import { lerRespostaDaIA, prepararImportacao, montarPoderFinal, separarItensPorAcessoRaca } from '../../core/importadorIA';
import { poderBloqueado, normalizarRacasAcesso, racasAcessoPadraoParaFicha, ehHabilidadeDeRaca, MENSAGEM_JOGADOR_NAO_CRIA_HABILIDADE_RACA, MENSAGEM_JOGADOR_NAO_EDITA_RACAS_ACESSO } from '../../core/racas';
import { verificarAcessoHabilidadeRaca } from '../../core/racasAcesso';
import { poderBloqueadoParaDono } from '../../core/racasVisibilidade';
import { ATRIBUTO_DANO_DADOS, normalizarValorDanoDados, normalizarDadosExtra, normalizarStatusFatores, resumirFormulaDeDano } from '../../core/danoDados';
import { interpretarFormulaDano } from '../../core/formulaDano';
import { comPontoDecimal, trocarEfeito } from '../../core/editarEfeito';
import { normalizarQuando, normalizarQuandoMultiplicador, ehPropriedadeMultiplicador, normalizarEscopo, ATRIBUTOS_COM_QUANDO, ATRIBUTOS_COM_ESCOPO, ATRIBUTOS_COM_ESCOPO_DANO, ATRIBUTOS_COM_ESCOPO_ESTADO } from '../../core/efeitosCondicionais';
import { normalizarUsos, limiteDeUsos, podeUsar, gastarUso, descreverUsos } from '../../core/usosPoder';
import { registrarGastoDeEnergia } from '../../core/zenkaiMedicao';
import { fatorCustoDosEstados } from '../../core/condicoes';
import { ESCALA_VAZIA, montarEscalasDoEfeito } from '../../core/escalaEfeito';
import { custoPorTurnoParaSalvar, lerCustosPorTurno, cobrarCustoDeAtivacao, faltaEnergiaParaLigar, desligarNaEdicao, desligarSemCascata, desligarPoderNoRascunho, desligarOutrosDoGrupo, acertarDependentes } from '../../core/custoPorTurno';
import { ligadosDoMesmoGrupo } from '../../core/grupoExclusivo';
import { fotoDoEquipado, guardadasDesde } from '../../core/contratoArma';
import { normalizarUsoHabilidade, tipoAcaoDoUso } from '../../core/usoHabilidade';
import { aplicarSemDefesa, lerSemDefesa } from '../../core/semDefesa';
import { avaliarRequisitos, textoFaltaRequisitos, normalizarOrigem, normalizarRequisitos, chavePoder, valorDaOrigem, comNomesNasReferencias, renomearNasReferencias } from '../../core/requisitosHabilidade';
import { normalizarRecargaConfig, recargaDigitadaInvalida, emRecarga, mensagemRecarga, iniciarRecarga } from '../../core/recargaPoder';
import { rolarAoDesligar, aplicarDanoEmSiMesmo } from '../../core/aoDesligar';
import { fatorDaFicha } from '../../services/vidaCombate';
import React, { createContext, useContext, useState, useRef, useMemo, useEffect, useLayoutEffect, useCallback } from 'react';
import useStore from '../../stores/useStore';
import { anotarAlvoDaArea } from '../../core/auraTurno';
import { rascunhoRecente } from '../../core/rascunhoSexta';
import { disponiveisParaJogador } from '../../core/bibliotecaRacial';
import { getMaximo } from '../../core/attributes';
import { enviarParaFeed } from '../../services/firebase-sync';
import { imagemParaFicha } from '../../services/imagemFicha';
import { normalizarEmpurrao, normalizarTecnica } from '../../core/empurrao';
import { useFichaAtiva, useCallSaveAtivo, useSalvarImediatoAtivo } from '../Ficha Def/FichaAlvoContext';
import { normalizarPasta, listarCaminhosPastas, renomearCaminhoPasta, migrarChavesPastasAbertas, chavesComPastasMae, chavePastaAberta, NOME_SEM_PASTA } from '../../core/pastas';
// 🔥 CORREÇÃO: a matemática "segura" que substituiu capturarMaximosAtuais/rescalarVitaisProporcional
// aqui na verdade misturava escalas -- comparava `ficha[v].atual` (SEMPRE guardado na escala
// COMPRIMIDA de calcVitalScale) contra `getMaximo(ficha, v)` (escala BRUTA/descomprimida) pra tirar
// uma "%", produzindo uma porcentagem errada sempre que o Máximo bruto do personagem já tivesse
// cruzado uma fronteira de compressão -- exatamente a população de personagens fortes/ascendidos
// pra quem essa compressão existe. `capturarMaximosAtuais`/`rescalarVitaisProporcional` (usadas
// corretamente em `arsenal/ArsenalFormContext.jsx`) já fazem essa conta na escala certa e têm testes
// dedicados (`core/vitals.rescalarVitais.test.js`) -- voltamos a usá-las.
import { getVitalMxDisplay, capturarMaximosAtuais, rescalarVitaisProporcional } from '../../core/vitals';
import { calcularGanhoFadigaOvercharge, calcularMultiplicadorOvercharge } from '../../core/dominios';
import { calcularGanhoFadigaMaestriaInsuficiente } from '../../core/fadiga';
import { definirEstagio, mudarContador, contadoresDoPoder, contadoresAvulsos, listaDeContadores, novoIdContador, normalizarContadorRascunho, referenciasDoContador, semReferenciasDoContador, planejarContadoresDoPoder, aplicarContadoresDoPoder, LIMITE_CONTADORES } from '../../core/contadores';
import { sincronizarEscudoDoPoder, normalizarEscudoAoLigar } from '../../core/escudos';
import { reutilizacaoFormVazio, reutilizacaoDoForm } from '../../core/reutilizacao';
import { normalizarGatilhos, achaGatilhoDoPoder } from '../../core/gatilhos';
import { conferirLimitesProgressao } from '../../core/receitasProgressao';
import { dispararEventoNaFicha, forcarGatilhoNaFicha, rngPreSorteado } from '../../core/gatilhosAplicar';
import { ESTAGIOS_PADRAO, normalizarEstagios, limitarEstagio } from '../../core/estagios';
import { moverPoderNaFicha, motivoNaoMover, textoMovido } from '../../core/moverPoder';
import { normalizarEscopoDoCusto } from '../../core/reducaoCustoEscopo';
import { ATRIBUTOS_AMPLIFICAR, normalizarEscopoAmplificar } from '../../core/amplificar';
import { SECOES_PADRAO, chaveRascunhoPoder, chaveAbaRascunhoPoder, rascunhoVazio, rascunhoDoPoder, rascunhoTemConteudo, rascunhoTemAlteracao, rascunhoDifere, completarRascunho } from '../../core/rascunhoPoder';

// 🪜 Rascunho do bloco "Estágios" do editor — nomes ficam como texto (um por linha) enquanto edita.
const estagiosEditorVazio = () => ({ ...ESTAGIOS_PADRAO, nomes: '' });

// Singular de cada categoria (lista única em core/categoriasPoder.js).
export const SINGULAR = Object.fromEntries(CATEGORIAS_PODER.map(c => [c.id, c.singular]));

const PoderesFormContext = createContext(null);

export function usePoderesForm() {
    const ctx = useContext(PoderesFormContext);
    if (!ctx) return null;
    return ctx;
}

// 📝 Lê/grava o rascunho na store sem assinar o estado: em testes com useStore simulado (sem getState)
// vira no-op e o formulário se comporta como antes (só em memória do componente).
const ROTULO_CATEGORIA = Object.fromEntries(CATEGORIAS_PODER.map(c => [c.id, c.nome]));
const lerStoreRascunho = () => (typeof useStore.getState === 'function' ? useStore.getState() : null);
const PASTAS_ABERTAS_VAZIO = {};

// persistirRascunho: o formulário do Grimório (PoderesPanel) guarda o rascunho na store (core/rascunhoPoder.js),
// um por dono da ficha + categoria, pra sobreviver a trocar de página do livro e de aba (Habilidades/Formas/Poderes).
export function PoderesFormProvider({ children, persistirRascunho = false }) {
    // 🔥 GRIMÓRIO DA ENTIDADE: dentro de um FichaAlvoProvider mirando outro personagem (livro do
    // Mestre, components/mestre/LivroEntidade.jsx) tudo aqui lê e grava a ficha DELE; fora disso é a
    // minha ficha, exatamente como sempre (FichaAlvoContext.jsx > useFichaAtiva).
    const { ficha: minhaFicha, updateFicha, nome: meuNome, souEuMesmo } = useFichaAtiva();
    const isMestre = useStore(s => s.isMestre);
    // 📂 Pastas abertas da lista (só em memória, por categoria::caminho): vive na store, não no componente da lista,
    // pra sobreviver a trocar de aba, de página do Grimório e a remontar o livro. Sem nada aberto = tudo fechado.
    const pastasAbertasStore = useStore(s => s.pastasAbertasPoder);
    // Sem a store real (testes com store simulada) cai num estado local, que só dura enquanto o provider estiver montado.
    const [pastasLocais, setPastasLocais] = useState(PASTAS_ABERTAS_VAZIO);
    const pastasAbertas = pastasAbertasStore || pastasLocais;
    const definirPastasAbertas = useCallback((chaves, aberta) => {
        const st = lerStoreRascunho();
        if (typeof st?.definirPastasPoder === 'function') { st.definirPastasPoder(chaves, aberta); return; }
        setPastasLocais(prev => { const prox = { ...prev }; (chaves || []).forEach(c => { if (aberta) prox[c] = true; else delete prox[c]; }); return prox; });
    }, []);
    const alternarPasta = useCallback((chave) => {
        const st = lerStoreRascunho();
        if (typeof st?.alternarPastaPoder === 'function') { st.alternarPastaPoder(chave); return; }
        setPastasLocais(prev => { const prox = { ...prev }; if (prox[chave]) delete prox[chave]; else prox[chave] = true; return prox; });
    }, []);
    const abrirPastaDoPoder = useCallback((categoria, pasta) => {
        const chaves = chavesComPastasMae(categoria, pasta);
        if (!chaves.length) chaves.push(chavePastaAberta(categoria, NOME_SEM_PASTA));
        definirPastasAbertas(chaves, true);
    }, [definirPastasAbertas]);
    const salvarFichaSilencioso = useCallSaveAtivo();
    const salvarFirebaseImediato = useSalvarImediatoAtivo();

    // O rascunho do editor (efeitos e "editando qual") mora na store pra MINHA ficha; para outro
    // personagem fica local, pra não se misturar com o meu editor aberto na minha própria aba.
    const efeitosTempGlobal = useStore(s => s.efeitosTemp);
    const setEfeitosTempGlobal = useStore(s => s.setEfeitosTemp);
    const efeitosTempPassivosGlobal = useStore(s => s.efeitosTempPassivos);
    const setEfeitosTempPassivosGlobal = useStore(s => s.setEfeitosTempPassivos);
    const poderEditandoIdGlobal = useStore(s => s.poderEditandoId);
    const setPoderEditandoIdGlobal = useStore(s => s.setPoderEditandoId);
    const [efeitosTempLocal, setEfeitosTempLocal] = useState([]);
    const [efeitosTempPassivosLocal, setEfeitosTempPassivosLocal] = useState([]);
    const [poderEditandoIdLocal, setPoderEditandoIdLocal] = useState(null);
    const efeitosTemp = souEuMesmo ? efeitosTempGlobal : efeitosTempLocal;
    const setEfeitosTemp = souEuMesmo ? setEfeitosTempGlobal : setEfeitosTempLocal;
    const efeitosTempPassivos = souEuMesmo ? efeitosTempPassivosGlobal : efeitosTempPassivosLocal;
    const setEfeitosTempPassivos = souEuMesmo ? setEfeitosTempPassivosGlobal : setEfeitosTempPassivosLocal;
    const poderEditandoId = souEuMesmo ? poderEditandoIdGlobal : poderEditandoIdLocal;
    const setPoderEditandoId = souEuMesmo ? setPoderEditandoIdGlobal : setPoderEditandoIdLocal;

    const [abaAtual, setAbaAtual] = useState(() => {
        if (!persistirRascunho) return 'habilidade';
        const salva = lerStoreRascunho()?.rascunhosPoder?.[chaveAbaRascunhoPoder(meuNome)];
        return SINGULAR[salva] ? salva : 'habilidade';
    });
    // Seções abertas do acordeão do formulário (só UI; acompanha o rascunho).
    const [secoesAbertas, setSecoesAbertas] = useState(() => ({ ...SECOES_PADRAO }));

    const [nomePoder, setNomePoder] = useState('');
    const [descricaoPoder, setDescricaoPoder] = useState(''); 
    const [poderVertente, setPoderVertente] = useState('');
    const [poderElemento, setPoderElemento] = useState('');
    const [elementosAfetados, setElementosAfetados] = useState(''); 
    const [imagemUrl, setImagemUrl] = useState('');
    const [dadosQtd, setDadosQtd] = useState(0);
    const [dadosFaces, setDadosFaces] = useState(20);
    // 🧮 Fórmula de dano (core/danoDados.js, core/formulaDano.js): outros tipos de dado e N x atributo (só no dano) + o texto colado e o aviso do que foi lido/ignorado.
    const [dadosExtraPoder, setDadosExtraPoder] = useState([]);
    const [statusFatoresPoder, setStatusFatoresPoder] = useState({});
    const [formulaDanoTexto, setFormulaDanoTexto] = useState('');
    const [formulaDanoAviso, setFormulaDanoAviso] = useState('');
    const [custoPercentual, setCustoPercentual] = useState(0);
    const [custoPercentualMax, setCustoPercentualMax] = useState(0);
    const [tipoAcao, setTipoAcao] = useState('');
    const [usoPoder, setUsoPoder] = useState('ligar'); // ⚔️ Como se usa (core/usoHabilidade.js)
    // 🔁 Usos limitados (core/usosPoder.js): vazio/0 = ilimitado.
    const [usosMaxPoder, setUsosMaxPoder] = useState('');
    const [usosPorPoder, setUsosPorPoder] = useState('cena');
    // 🔋 Custo por turno ligado e ⏳ recarga em turnos (core/custoPorTurno.js, core/recargaPoder.js): rascunho do editor.
    const [custoTurnoPoder, setCustoTurnoPoder] = useState({ modo: 'fixo', valor: '', energia: 'mana' });
    // Custos por turno em OUTRAS energias além do principal (ex.: 10% de Corpo e 10% de Aura): lista de { modo, valor, energia }.
    const [custoTurnoExtrasPoder, setCustoTurnoExtrasPoder] = useState([]);
    // 💥 Cobrar o custo por turno também ao LIGAR (opção por Poder; ausente = só liga).
    const [cobrarAoAtivarPoder, setCobrarAoAtivarPoder] = useState(false);
    const [recargaTurnosPoder, setRecargaTurnosPoder] = useState('');
    // 🔁 Reutilização do golpe (core/reutilizacao.js): rascunho do editor (por nº de alvos ou por chance).
    const [reutilizacaoPoder, setReutilizacaoPoder] = useState(reutilizacaoFormVazio());
    const [escudoPoder, setEscudoPoder] = useState({ nome: '', valor: '', tipo: 'escudo' });
    // 🔔 Gatilhos do Poder (core/gatilhos.js): rascunho do editor.
    const [gatilhosPoder, setGatilhosPoder] = useState([]);
    // Gatilhos como estavam ao ABRIR o rascunho: só se o usuário NÃO mexeu no `armado` (checkbox "começa armado") a ficha viva vence ao gravar.
    const gatilhosAberturaRef = useRef([]);
    const [gatilhosDescartados, setGatilhosDescartados] = useState([]);
    // 🔢 Contadores deste poder (core/contadores.js): rascunho [{ id, nome, min, max, reset? }]; só vão para ficha.contadores junto com o poder.
    const [contadoresPoder, setContadoresPoder] = useState([]);
    const cenaAtivaId = useStore(s => s.cenario?.ativa) || 'default';
    // 🧬 Catálogo de Raças da mesa (core/racas.js), lido por ref para os handlers de gravar/importar.
    const cenarioMesa = useStore(s => s.cenario);
    const cenarioMesaRef = useRef(cenarioMesa);
    cenarioMesaRef.current = cenarioMesa;
    const [semComoPoder, setSemComoPoder] = useState(false);
    const [danoVerdadeiroPoder, setDanoVerdadeiroPoder] = useState(false);
    const [semDefesaPoder, setSemDefesaPoder] = useState({}); // 🎯 Indesviável/Imbloqueável (core/semDefesa.js)
    const [poderAlcance, setPoderAlcance] = useState(1);
    const [poderEmpurrao, setPoderEmpurrao] = useState('');
    const [origemPoder, setOrigemPoder] = useState(null); // 🌳 de onde nasce (core/requisitosHabilidade.js)
    const [requisitosPoder, setRequisitosPoder] = useState([]); // 🌳 o que precisa para ligar/usar
    const [poderArremesso, setPoderArremesso] = useState(null); // como o Empurra funciona (core/empurrao.js > normalizarTecnica)
    const [poderArea, setPoderArea] = useState(0);
    const [armaVinculada, setArmaVinculada] = useState('');
    const [maestriaPoder, setMaestriaPoderBruto] = useState(0);
    const [maestriaMexida, setMaestriaMexida] = useState(false);
    const setMaestriaPoder = useCallback((v) => { setMaestriaPoderBruto(v); setMaestriaMexida(true); }, []);
    const [fadigaPorUsoPoder, setFadigaPorUsoPoder] = useState(15);
    const [maestriaRequeridaPoder, setMaestriaRequeridaPoder] = useState(0);
    const [pastaPoder, setPastaPoder] = useState('');
    const [estagiosEditor, setEstagiosEditorBruto] = useState(estagiosEditorVazio);
    const setEstagiosEditor = useCallback((parcial) => setEstagiosEditorBruto(prev => ({ ...prev, ...parcial })), []);
    
    const [nomeEfeito, setNomeEfeito] = useState('');
    const [novoAtr, setNovoAtr] = useState('forca');
    const [novoProp, setNovoProp] = useState('base');
    const [novoVal, setNovoVal] = useState('');
    const [novoQuando, setNovoQuando] = useState('');
    const [novoEscopo, setNovoEscopo] = useState('');
    
    const [nomeEfeitoPassivo, setNomeEfeitoPassivo] = useState('');
    const [novoAtrPassivo, setNovoAtrPassivo] = useState('evasiva');
    const [novoPropPassivo, setNovoPropPassivo] = useState('base');
    const [novoValPassivo, setNovoValPassivo] = useState('');
    const [novoQuandoPassivo, setNovoQuandoPassivo] = useState('');
    const [novoEscopoPassivo, setNovoEscopoPassivo] = useState('');
    // 🔢 Escalar o efeito com um contador (efeito.escalaContador = { contadorId, fator }); campos transitórios do formulário de efeito.
    // E por aliado em campo (efeito.escalaAliados = { fator, filtro? }). Objeto: { contadorId, fator, aliFator, aliTipo, aliValor }.
    const [novoEscala, setNovoEscala] = useState(ESCALA_VAZIA);
    const [novoEscalaPassivo, setNovoEscalaPassivo] = useState(ESCALA_VAZIA);

    const [uploadingImg, setUploadingImg] = useState(false);
    const [vincularAberto, setVincularAberto] = useState(null);

    const [poderPreparandoId, setPoderPreparandoId] = useState(null);
    const [overchargeAtivo, setOverchargeAtivo] = useState(false);

    const formRef = useRef(null);
    const vincularRef = useRef(null);

    useEffect(() => {
        if (!vincularAberto) return;
        const handler = (e) => {
            if (vincularRef.current && !vincularRef.current.contains(e.target)) {
                setVincularAberto(null);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [vincularAberto]);

    // Monta o efeito com a condição ("quando") e o escopo opcionais; devolve null (e avisa) se algum estiver incompleto.
    // Condição e escopo só valem nos atributos que os leem; valores que sobraram de outro atributo escolhido antes são ignorados.
    const montarEfeitoNovo = useCallback((nome, atributo, propriedade, valorDigitado, quando, escopo, escalaForm = ESCALA_VAZIA) => {
        let valor = comPontoDecimal(valorDigitado); // "2,5" = 2.5
        // 🎲 Dado de dano: o valor é "NdM" (ex.: 20d6), sempre na propriedade base; escrito de outro jeito não entra.
        if (atributo === ATRIBUTO_DANO_DADOS) {
            valor = normalizarValorDanoDados(valorDigitado);
            if (!valor) { alert('Dado de dano inválido: escreva no formato NdM, por exemplo 20d6 (de 1 a 1000 dados e de 1 a 1000 faces).'); return null; }
            propriedade = 'base';
        }
        // Multiplicador (mgeral...) aceita só as condições da própria ficha (em_combate, empunhando_arma); as de alvo não valem.
        const ehMult = ehPropriedadeMultiplicador(propriedade);
        const q = ehMult ? normalizarQuandoMultiplicador(quando) : (ATRIBUTOS_COM_QUANDO.includes(atributo) ? normalizarQuando(quando) : '');
        if (q === null && ehMult && normalizarQuando(quando)) { alert('Multiplicador só aceita a condição "Em combate" ou "Empunhando uma arma" (condições do alvo não valem em multiplicador).'); return null; }
        if (q === null) { alert('A condição do efeito está incompleta: escolha o estado, o tipo de arma ou o %.'); return null; }
        let esc = '';
        if (ATRIBUTOS_COM_ESCOPO.includes(atributo)) {
            esc = normalizarEscopo(escopo);
            if (esc === null || escopo === 'teste:') { alert('O escopo do efeito está incompleto: escolha qual teste.'); return null; }
        }
        if (ATRIBUTOS_COM_ESCOPO_ESTADO.includes(atributo)) {
            esc = normalizarEscopo(escopo, atributo);
            if (!esc) { alert('Escolha a qual estado o efeito se aplica (ou "Todos os estados").'); return null; }
        }
        // 🛡️ Redução de dano: contra qual dano vale (vazio = todo dano; sobra do escopo de outro atributo também, como o campo mostra).
        if (ATRIBUTOS_COM_ESCOPO_DANO.includes(atributo)) {
            esc = normalizarEscopo(escopo, atributo) || '';
            if (atributo === 'converter_elemento' && !esc) { alert('Escolha em qual elemento o golpe recebido se converte.'); return null; }
            if (atributo === 'elemento_no_corpo' && !esc) { alert('Escolha em qual elemento o personagem fica envolto.'); return null; }
            if (atributo === 'elemento_no_corpo' && !(parseFloat(valor) >= 1)) { alert('Elemento no corpo: use 1 (elemento normal) ou 2 (versão Verdadeira).'); return null; }
            if (atributo === 'dominio_elemental' && !esc) { alert('Escolha de qual elemento o Domínio sobe.'); return null; }
            if (atributo === 'dominio_elemental' && !(parseFloat(valor) >= 1) && !(escalaForm && escalaForm.contadorId)) { alert('Domínio elemental: use de 1 a 10 (quantos níveis o Domínio sobe).'); return null; }
            if (atributo === 'reducao_dano_fixa' && !(parseFloat(valor) > 0)) { alert('Redução fixa: use um valor maior que 0 (quantos pontos de dano são negados por golpe).'); return null; }
        }
        // 💸 Redução de Custo com escopo: só nas técnicas daquele elemento/categoria/polaridade (core/reducaoCustoEscopo.js).
        if (String(propriedade || '').toLowerCase() === 'reducaocusto') esc = normalizarEscopoDoCusto(escopo) || '';
        // 🔆 Amplificar: precisa dizer quais técnicas (core/amplificar.js).
        if (ATRIBUTOS_AMPLIFICAR.includes(atributo)) {
            esc = normalizarEscopoAmplificar(escopo);
            if (!esc) { alert('Amplificar: diga quais técnicas, como pasta:Fênix, poder:Fênix Negra ou nome:Fênix.'); return null; }
            if (!(parseFloat(valor) > 1)) { alert('Amplificar: use um valor maior que 1 (3 = os efeitos valem o triplo).'); return null; }
        }
        // 🔢 Escalas (core/efeitos-resolver.js): por contador e/ou por aliado em campo; fator numérico diferente de 0 (até 1.000.000); dado de dano não escala.
        const escalas = montarEscalasDoEfeito(escalaForm, atributo);
        if (escalas.erro) { alert(escalas.erro); return null; }
        if (escalas.campos.valeParaInimigos && propriedade !== 'base') { alert('Penalidade para os inimigos só vale com a propriedade BASE.'); return null; }
        if (escalas.campos.valeParaInimigos && !(parseFloat(valor) < 0)) { alert('Penalidade para os inimigos: use um valor NEGATIVO (ex.: -4).'); return null; }
        return { nome, atributo, propriedade, valor, ...(q ? { quando: q } : {}), ...(esc ? { escopo: esc } : {}), ...escalas.campos };
    }, []);

    // 🧮 Lê a fórmula de dano colada (core/formulaDano.js) e preenche dados, dados extras e N x atributo; o que não deu para ler com certeza é mostrado, nunca chutado.
    const aplicarFormulaDano = useCallback(() => {
        const lida = interpretarFormulaDano(formulaDanoTexto);
        // O que vai para o estado passa de novo pela validação (atributo conhecido, fator de 1 a 1000).
        const r = { ...lida, fatores: normalizarStatusFatores(lida.fatores).fatores };
        const [principal, ...extras] = r.dados;
        const atributosLidos = Object.keys(r.fatores);
        if (!principal && atributosLidos.length === 0) {
            setFormulaDanoAviso(r.ignorados.length > 0 ? `Nada reconhecido. Ignorado: ${r.ignorados.join(', ')}.` : 'Escreva uma fórmula, por exemplo 100d4+3*dex+3*PM.');
            return;
        }
        if (principal) { setDadosQtd(principal.qtd); setDadosFaces(principal.faces); setDadosExtraPoder(extras); }
        setStatusFatoresPoder(r.fatores);
        const partes = [`Aplicado: ${resumirFormulaDeDano({ dadosQtd: principal ? principal.qtd : 0, dadosFaces: principal ? principal.faces : 0, dadosExtra: extras, statusFatores: r.fatores }) || 'nada'}.`];
        if (r.fixo > 0) partes.push(`Valor fixo +${r.fixo} não aplicado (não há campo para ele).`);
        if (r.ignorados.length > 0) partes.push(`Ignorado: ${r.ignorados.join(', ')}.`);
        partes.push('Os fatores (N x atributo) valem só no dano.');
        setFormulaDanoAviso(partes.join(' '));
    }, [formulaDanoTexto, setDadosQtd, setDadosFaces]);

    const addEfeitoTemp = useCallback(() => {
        if (!novoVal || !nomeEfeito.trim()) { alert('Preencha o nome e o valor do efeito!'); return; }
        const efeito = montarEfeitoNovo(nomeEfeito.trim(), novoAtr, novoProp, novoVal, novoQuando, novoEscopo, novoEscala);
        if (!efeito) return;
        setEfeitosTemp([...efeitosTemp, efeito]);
        setNovoVal('');
        setNomeEfeito('');
        setNovoQuando('');
        setNovoEscopo('');
        setNovoEscala(ESCALA_VAZIA);
    }, [novoVal, nomeEfeito, novoAtr, novoProp, novoQuando, novoEscopo, novoEscala, efeitosTemp, setEfeitosTemp, montarEfeitoNovo]);

    const removerEfeitoTemp = useCallback((index) => {
        setEfeitosTemp(efeitosTemp.filter((_, i) => i !== index));
    }, [efeitosTemp, setEfeitosTemp]);

    // ✏️ Muda só o valor de um efeito já na lista (core/editarEfeito.js), sem apagar e criar de novo.
    const editarEfeitoTemp = useCallback((index, efeito) => setEfeitosTemp(trocarEfeito(efeitosTemp, index, efeito)), [efeitosTemp, setEfeitosTemp]);
    const editarEfeitoPassivoTemp = useCallback((index, efeito) => setEfeitosTempPassivos(trocarEfeito(efeitosTempPassivos, index, efeito)), [efeitosTempPassivos, setEfeitosTempPassivos]);

    const addEfeitoPassivoTemp = useCallback(() => {
        if (!novoValPassivo || !nomeEfeitoPassivo.trim()) { alert('Preencha o nome e o valor do efeito passivo!'); return; }
        const efeito = montarEfeitoNovo(nomeEfeitoPassivo.trim(), novoAtrPassivo, novoPropPassivo, novoValPassivo, novoQuandoPassivo, novoEscopoPassivo, novoEscalaPassivo);
        if (!efeito) return;
        setEfeitosTempPassivos([...efeitosTempPassivos, efeito]);
        setNovoValPassivo('');
        setNomeEfeitoPassivo('');
        setNovoQuandoPassivo('');
        setNovoEscopoPassivo('');
        setNovoEscalaPassivo(ESCALA_VAZIA);
    }, [novoValPassivo, nomeEfeitoPassivo, novoAtrPassivo, novoPropPassivo, novoQuandoPassivo, novoEscopoPassivo, novoEscalaPassivo, efeitosTempPassivos, setEfeitosTempPassivos, montarEfeitoNovo]);

    const removerEfeitoPassivoTemp = useCallback((index) => {
        setEfeitosTempPassivos(efeitosTempPassivos.filter((_, i) => i !== index));
    }, [efeitosTempPassivos, setEfeitosTempPassivos]);

    const handleImageUpload = useCallback(async (e) => {
        const campo = e.target;
        const file = campo.files[0];
        if (!file) return;
        
        setUploadingImg(true);
        try {
            setImagemUrl(await imagemParaFicha(file));
        } catch (err) {
            console.error(err);
            alert(err?.message || 'Erro ao enviar a imagem!');
        } finally {
            setUploadingImg(false);
            campo.value = ''; // permite anexar o mesmo arquivo de novo
        }
    }, []);

    // Aplica um rascunho completo em TODOS os campos do formulário (vazio = limpa tudo).
    const aplicarRascunho = useCallback((bruto) => {
        const r = completarRascunho(bruto);
        setPoderEditandoId(r.poderEditandoId);
        setNomePoder(r.nome);
        setDescricaoPoder(r.descricao);
        setPoderVertente(r.vertente);
        setPoderElemento(r.elemento);
        setElementosAfetados(r.elementosAfetados);
        setImagemUrl(r.imagemUrl);
        setDadosQtd(r.dadosQtd);
        setDadosFaces(r.dadosFaces);
        setDadosExtraPoder(r.dadosExtra);
        setStatusFatoresPoder(r.statusFatores);
        setFormulaDanoTexto('');
        setFormulaDanoAviso('');
        setCustoPercentual(r.custoPercentual);
        setCustoPercentualMax(r.custoPercentualMax);
        setSemComoPoder(r.semComoPoder);
        setDanoVerdadeiroPoder(r.danoVerdadeiro);
        setSemDefesaPoder(r.semDefesa);
        setTipoAcao(r.tipoAcao);
        setUsoPoder(r.uso || 'ligar');
        setUsosMaxPoder(r.usosMax);
        setUsosPorPoder(r.usosPor);
        setCustoTurnoPoder(r.custoTurno);
        setCustoTurnoExtrasPoder(r.custoTurnoExtras);
        setCobrarAoAtivarPoder(r.cobrarAoAtivar === true);
        setRecargaTurnosPoder(r.recargaTurnos);
        setReutilizacaoPoder(r.reutilizacao);
        setEscudoPoder(r.escudo);
        setGatilhosPoder(r.gatilhos);
        gatilhosAberturaRef.current = Array.isArray(r.gatilhos) ? JSON.parse(JSON.stringify(r.gatilhos)) : [];
        setGatilhosDescartados(r.gatilhosDescartados);
        setContadoresPoder(r.contadoresRascunho);
        setPoderAlcance(r.alcance);
        setPoderEmpurrao(r.empurrao);
        setPoderArremesso(r.arremesso || null);
        setOrigemPoder(r.nasceDe || null);
        setRequisitosPoder(Array.isArray(r.requisitos) ? r.requisitos : []);
        setPoderArea(r.area);
        setArmaVinculada(r.arma);
        setMaestriaPoderBruto(r.maestria);
        setMaestriaMexida(r.maestriaMexida === true);
        setFadigaPorUsoPoder(r.fadigaPorUso);
        // Sem isto, a próxima Habilidade criada herdava a Maestria Requerida da última editada.
        setMaestriaRequeridaPoder(r.maestriaRequerida);
        setPastaPoder(r.pasta);
        setEstagiosEditorBruto(r.estagios);
        setEfeitosTemp(r.efeitos); // cura antiga já vem em % (completarRascunho > core/curaPercentual.js)
        setEfeitosTempPassivos(r.efeitosPassivos);
        setNomeEfeito(r.nomeEfeito);
        setNovoAtr(r.novoAtr);
        setNovoProp(r.novoProp);
        setNovoVal(r.novoVal);
        setNovoQuando(r.novoQuando);
        setNovoEscopo(r.novoEscopo);
        setNomeEfeitoPassivo(r.nomeEfeitoPassivo);
        setNovoAtrPassivo(r.novoAtrPassivo);
        setNovoPropPassivo(r.novoPropPassivo);
        setNovoValPassivo(r.novoValPassivo);
        setNovoQuandoPassivo(r.novoQuandoPassivo);
        setNovoEscopoPassivo(r.novoEscopoPassivo);
        setNovoEscala(r.novoEscala || ESCALA_VAZIA);
        setNovoEscalaPassivo(r.novoEscalaPassivo || ESCALA_VAZIA);
        setSecoesAbertas(r.abertas);
    }, [setPoderEditandoId, setEfeitosTemp, setEfeitosTempPassivos]);

    // Descarta o formulário (limpa todos os campos, inclusive o "Quando"/escopo/nome dos efeitos em digitação).
    const cancelarEdicaoPoder = useCallback(() => { aplicarRascunho(rascunhoVazio()); }, [aplicarRascunho]);

    // ===== Rascunho persistente (só com persistirRascunho) =====
    // O estado do formulário continua nos useState acima; a cada mudança uma cópia JSON vai pra store
    // (rascunhosPoder[dono|categoria]) e é recarregada ao remontar ou trocar de categoria.
    const chaveRascunho = persistirRascunho ? chaveRascunhoPoder(meuNome, abaAtual) : null;
    const chaveRascunhoRef = useRef(chaveRascunho);
    chaveRascunhoRef.current = chaveRascunho;
    const fichaRef = useRef(minhaFicha);
    fichaRef.current = minhaFicha;
    const [chaveCarregada, setChaveCarregada] = useState(null);

    // Objeto do rascunho atual (sem serializar nada): só muda de referência quando algum campo muda.
    const rascunhoAtual = useMemo(() => ({
        poderEditandoId: poderEditandoId ?? null,
        nome: nomePoder, descricao: descricaoPoder, vertente: poderVertente, elemento: poderElemento, elementosAfetados, imagemUrl,
        dadosQtd, dadosFaces, dadosExtra: dadosExtraPoder, statusFatores: statusFatoresPoder, custoPercentual, custoPercentualMax, semComoPoder, danoVerdadeiro: danoVerdadeiroPoder, semDefesa: semDefesaPoder, tipoAcao, uso: usoPoder,
        usosMax: usosMaxPoder, usosPor: usosPorPoder, custoTurno: custoTurnoPoder, custoTurnoExtras: custoTurnoExtrasPoder, cobrarAoAtivar: cobrarAoAtivarPoder, recargaTurnos: recargaTurnosPoder, reutilizacao: reutilizacaoPoder, escudo: escudoPoder,
        gatilhos: gatilhosPoder, gatilhosDescartados, contadoresRascunho: contadoresPoder,
        alcance: poderAlcance, area: poderArea, arma: armaVinculada, empurrao: poderEmpurrao, arremesso: poderArremesso,
        nasceDe: origemPoder, requisitos: requisitosPoder,
        maestria: maestriaPoder, maestriaMexida, fadigaPorUso: fadigaPorUsoPoder, maestriaRequerida: maestriaRequeridaPoder,
        pasta: pastaPoder, estagios: estagiosEditor, efeitos: efeitosTemp, efeitosPassivos: efeitosTempPassivos,
        nomeEfeito, novoAtr, novoProp, novoVal, novoQuando, novoEscopo,
        nomeEfeitoPassivo, novoAtrPassivo, novoPropPassivo, novoValPassivo, novoQuandoPassivo, novoEscopoPassivo,
        novoEscala, novoEscalaPassivo,
        abertas: secoesAbertas,
    }), [
        poderEditandoId, nomePoder, descricaoPoder, poderVertente, poderElemento, elementosAfetados, imagemUrl,
        dadosQtd, dadosFaces, dadosExtraPoder, statusFatoresPoder, custoPercentual, custoPercentualMax, semComoPoder, danoVerdadeiroPoder, semDefesaPoder, tipoAcao, usoPoder,
        usosMaxPoder, usosPorPoder, custoTurnoPoder, custoTurnoExtrasPoder, cobrarAoAtivarPoder, recargaTurnosPoder, reutilizacaoPoder, escudoPoder, gatilhosPoder, gatilhosDescartados, contadoresPoder,
        poderAlcance, poderEmpurrao, poderArremesso, origemPoder, requisitosPoder, poderArea, armaVinculada, maestriaPoder, maestriaMexida, fadigaPorUsoPoder, maestriaRequeridaPoder,
        pastaPoder, estagiosEditor, efeitosTemp, efeitosTempPassivos,
        nomeEfeito, novoAtr, novoProp, novoVal, novoQuando, novoEscopo,
        nomeEfeitoPassivo, novoAtrPassivo, novoPropPassivo, novoValPassivo, novoQuandoPassivo, novoEscopoPassivo,
        novoEscala, novoEscalaPassivo,
        secoesAbertas,
    ]);
    const rascunhoRef = useRef(rascunhoAtual);
    rascunhoRef.current = rascunhoAtual;
    const chaveCarregadaRef = useRef(null);
    const timerRascunhoRef = useRef(null);
    const rascunhoSujoRef = useRef(false);

    // Grava agora o rascunho pendente na store (clone só aqui, nunca a cada render). Usa a chave JÁ carregada,
    // então um flush na troca de aba/desmontagem ainda cai na chave antiga.
    const gravarRascunho = useCallback(() => {
        if (timerRascunhoRef.current) { clearTimeout(timerRascunhoRef.current); timerRascunhoRef.current = null; }
        if (!rascunhoSujoRef.current) return;
        rascunhoSujoRef.current = false;
        const chave = chaveCarregadaRef.current;
        const st = lerStoreRascunho();
        if (!chave || !st) return;
        const r = rascunhoRef.current;
        if (r.poderEditandoId == null && !rascunhoTemConteudo(r)) st.limparRascunhoPoder?.(chave);
        else st.setRascunhoPoder?.(chave, JSON.parse(JSON.stringify(r)));
    }, []);

    // Ao montar / trocar de dono ou categoria: recarrega o rascunho dessa chave (ou limpa se não houver).
    // Nunca restaura `poderEditandoId` sem os campos, e descarta o id se o poder já não existe na ficha.
    // O cleanup grava o que estiver pendente (troca de aba/dono e desmontagem) antes de carregar a próxima chave.
    useLayoutEffect(() => {
        if (!chaveRascunho) return undefined;
        let r = lerStoreRascunho()?.rascunhosPoder?.[chaveRascunho];
        if (r && typeof r === 'object') {
            r = completarRascunho(r);
            if (r.poderEditandoId != null && !(fichaRef.current?.poderes || []).some(po => po && po.id === r.poderEditandoId)) r.poderEditandoId = null;
        } else {
            r = rascunhoVazio();
        }
        aplicarRascunho(r);
        chaveCarregadaRef.current = chaveRascunho;
        setChaveCarregada(chaveRascunho);
        return () => {
            gravarRascunho();
            chaveCarregadaRef.current = null;
        };
    }, [chaveRascunho]); // eslint-disable-line react-hooks/exhaustive-deps

    // Mudou algo no formulário: agenda a gravação (debounce curto). Só depois de carregar a chave atual,
    // pra não sobrescrever com valores velhos. Sem persistirRascunho não faz nada.
    useEffect(() => {
        if (!chaveRascunho || chaveCarregada !== chaveRascunho) return;
        rascunhoSujoRef.current = true;
        if (timerRascunhoRef.current) clearTimeout(timerRascunhoRef.current);
        timerRascunhoRef.current = setTimeout(gravarRascunho, 300);
    }, [rascunhoAtual, chaveCarregada, chaveRascunho, gravarRascunho]);

    useEffect(() => {
        if (!persistirRascunho) return;
        lerStoreRascunho()?.setRascunhoPoder?.(chaveAbaRascunhoPoder(meuNome), abaAtual);
    }, [persistirRascunho, meuNome, abaAtual]);

    // Há algo escrito que se perderia? Calculado sob demanda (não a cada render), lendo os refs mais recentes.
    const temAlteracaoNaoGravada = useCallback(
        () => rascunhoTemAlteracao(rascunhoRef.current, fichaRef.current?.poderes, fichaRef.current?.contadores),
        []
    );

    // Troca de categoria: com rascunho persistente cada categoria mantém o seu (grava o pendente antes); sem ele, limpa como antes.
    const trocarAba = useCallback((nova) => {
        if (persistirRascunho) gravarRascunho();
        setAbaAtual(nova);
        if (!persistirRascunho) cancelarEdicaoPoder();
    }, [persistirRascunho, gravarRascunho, cancelarEdicaoPoder]);

    // 🛠️ A Sexta-Feira montou uma habilidade/poder na MINHA ficha: abre a categoria e a pasta dela (o item pisca na
    // lista — PoderesSubComponents). Uma vez por destaque; o rascunho de cada categoria fica como estava (trocarAba).
    const destaqueSexta = useStore(s => s.destaqueSexta);
    const destaqueTratadoRef = useRef(null);
    useEffect(() => {
        if (!souEuMesmo || !destaqueSexta || destaqueSexta.campo !== 'poderes') return;
        const chave = `${destaqueSexta.id}@${destaqueSexta.em}`;
        if (destaqueTratadoRef.current === chave) return;
        // 🧩 Item que mora dentro de outro cartão (core/grimorioCartao.js): abre a categoria e a pasta do cartão de fora.
        const p = itemDeFora(minhaFicha?.poderes, destaqueSexta.id);
        if (!p) return;
        destaqueTratadoRef.current = chave;
        const categoria = categoriaDoPoderFicha(p);
        if (categoria && categoria !== (idCategoriaPoder(abaAtual) || String(abaAtual || '').toLowerCase())) trocarAba(categoria);
        abrirPastaDoPoder(categoria, p.pasta);
    }, [destaqueSexta, souEuMesmo, minhaFicha, abaAtual, trocarAba, abrirPastaDoPoder]);
    // ✍️ A Sexta-Feira está escrevendo o rascunho de um poder para a MINHA ficha: abre a categoria dele (o rascunho
    // aparece no topo da lista — components/ia/RascunhoSexta.jsx). Uma vez por rascunho, e só logo que ele aparece.
    const rascunhoSexta = useStore(s => s.rascunhoSexta);
    const rascunhoTratadoRef = useRef(null);
    useEffect(() => {
        if (!souEuMesmo || !rascunhoSexta || rascunhoSexta.campo !== 'poderes' || !rascunhoRecente(rascunhoSexta)) return;
        const chave = `${rascunhoSexta.id}@${rascunhoSexta.em}`;
        if (rascunhoTratadoRef.current === chave) return;
        rascunhoTratadoRef.current = chave;
        const categoria = categoriaDoPoderFicha(rascunhoSexta.objeto || {});
        if (categoria && categoria !== (idCategoriaPoder(abaAtual) || String(abaAtual || '').toLowerCase())) trocarAba(categoria);
    }, [rascunhoSexta, souEuMesmo, abaAtual, trocarAba]);

    // 📚 A aba 🧬 Habilidades de Raça também aparece quando a biblioteca da mesa tem algo disponível para a Raça do personagem (mesmo sem nenhum poder dela).
    const temDisponiveisBiblioteca = useMemo(() => disponiveisParaJogador(cenarioMesa, minhaFicha).length > 0, [cenarioMesa, minhaFicha]);
    // Aba aberta que deixou de existir para esta ficha (liberação retirada, ou o Mestre abriu outra entidade sem a liberação e sem poderes ali): volta para Habilidades.
    // Não rebaixa na carga inicial: a ficha ainda pode ser a padrão, e a aba lembrada do rascunho (ex.: 'infinity') voltaria a ser visível quando a ficha real chegar.
    const abaVistaRef = useRef(null); // { nome, aba } da última vez em que a aba atual estava visível
    const avaliouRef = useRef(false);
    useEffect(() => {
        if (!minhaFicha) return;
        // Só para categorias conhecidas e escondidas (as liberáveis); valor desconhecido não é mexido aqui.
        if (!SINGULAR[abaAtual]) return;
        const visivel = categoriasVisiveisNaFicha(minhaFicha, { isMestre, comDisponiveis: temDisponiveisBiblioteca }).some(c => c.id === abaAtual);
        const jaAvaliou = avaliouRef.current;
        avaliouRef.current = true;
        if (visivel) { abaVistaRef.current = { nome: meuNome, aba: abaAtual }; return; }
        const vista = abaVistaRef.current;
        const eraVisivel = !!vista && vista.nome === meuNome && vista.aba === abaAtual;
        const trocouDeEntidade = !!vista && vista.nome !== meuNome;
        // Primeira avaliação sem nunca ter visto a aba visível = carga inicial: espera a ficha real.
        if (eraVisivel || trocouDeEntidade || jaAvaliou) {
            abaVistaRef.current = null;
            trocarAba('habilidade');
        }
    }, [minhaFicha, meuNome, abaAtual, trocarAba, isMestre, temDisponiveisBiblioteca]);

    // Botão Cancelar: pede confirmação se há algo escrito (ou alterado, ao reescrever um poder existente).
    const cancelarEdicaoComConfirmacao = useCallback(() => {
        if (temAlteracaoNaoGravada() && !window.confirm('Descartar o que foi escrito neste formulário? Isso não pode ser desfeito.')) return;
        cancelarEdicaoPoder();
    }, [temAlteracaoNaoGravada, cancelarEdicaoPoder]);

    // Trava de reentrância: enquanto o diálogo de exceção de Raça está aberto, outro clique em Gravar não abre outro nem duplica o poder.
    const salvandoRef = useRef(false);
    const salvarNovoPoderInterno = useCallback(async () => {
        const n = nomePoder.trim();
        if (!n || (!efeitosTemp.length && !efeitosTempPassivos.length && dadosQtd === 0 && !descricaoPoder.trim())) {
            alert('Falta nome ou efeitos (ou dados/descrição)!');
            return;
        }

        // 🔋 Custo por turno inválido (% acima de 100, valor negativo, energia/modo inválido): avisa e não salva com menos custos do que o digitado.
        const avisoCusto = [custoTurnoPoder, ...custoTurnoExtrasPoder].map(c => lerCustosPorTurno([c]).aviso).find(Boolean);
        if (avisoCusto) { alert(avisoCusto.replace('ignorado', 'inválido') + ' Corrija o custo por turno antes de salvar.'); return; }

        if (recargaDigitadaInvalida(recargaTurnosPoder)) { alert('Recarga inválida: use um número de turnos (3) ou um dado (1d4+1).'); return; }

        // 🔁 Reutilização inválida (campo preenchido pela metade): avisa e não salva, em vez de gravar uma regra diferente da digitada.
        const reutSalva = reutilizacaoDoForm(reutilizacaoPoder);
        if (reutSalva.erro) { alert(reutSalva.erro); return; }

        const descSafe = descricaoPoder || "";
        const vertSafe = poderVertente || "";
        const elemSafe = poderElemento || "";
        const afetaSafe = elementosAfetados || "";
        const urlSafe = imagemUrl || "";
        const armaSafe = armaVinculada || "";
        // 🌳 Origem e Requisitos: nunca a si mesmo (a origem não pode ser ela, e um requisito "ela ligada" travaria para sempre).
        const chavePropria = poderEditandoId !== null && poderEditandoId !== undefined ? chavePoder(poderEditandoId) : '';
        // ⚔️ Como se usa: Forma é sempre Liga/Desliga; Infusão sempre gasta Ação Bônus.
        const usoSalvo = abaAtual === 'forma' ? 'ligar' : normalizarUsoHabilidade(usoPoder);
        const tipoAcaoSalvo = normalizarTipoAcao(tipoAcaoDoUso(usoSalvo, tipoAcao));
        const origemNorm = normalizarOrigem(origemPoder);
        const origemPropria = origemNorm && valorDaOrigem(origemNorm, minhaFicha) !== chavePropria ? origemNorm : null;
        const requisitosProprios = normalizarRequisitos(requisitosPoder).filter(r => !(r.tipo === 'ligado' && r.ref.tipo === 'poder' && r.ref.id !== undefined && chavePoder(r.ref.id) === chavePropria));
        // Cada referência leva o nome do item: numa cópia para outra ficha (Ensinar/Dar/modelo) ele é achado pelo nome.
        const { nasceDe: origemSalva, requisitos: requisitosSalvos } = comNomesNasReferencias(minhaFicha, { nasceDe: origemPropria, requisitos: requisitosProprios });
        // 🧮 Dados extras e N x atributo (só no dano): gravados já validados; vazio apaga o campo.
        const dadosExtraSalvos = normalizarDadosExtra(dadosExtraPoder).lista;
        const fatoresSalvos = normalizarStatusFatores(statusFatoresPoder).fatores;
        // 🪜 Estágios (core/estagios.js): só grava a config quando ligada; desligar apaga tudo.
        const limiteUsos = normalizarUsos(usosMaxPoder, usosPorPoder);
        const custoTurno = custoPorTurnoParaSalvar([custoTurnoPoder, ...custoTurnoExtrasPoder]);
        const recargaN = normalizarRecargaConfig(recargaTurnosPoder);
        const escudoLigar = normalizarEscudoAoLigar(escudoPoder);
        const normGatilhosSalvar = normalizarGatilhos(gatilhosPoder);
        const gatilhosSalvos = normGatilhosSalvar.gatilhos;
        // Gatilho que não passou na validação NÃO é gravado em silêncio: avisa quais foram descartados.
        if (normGatilhosSalvar.descartados.length > 0) {
            const listaDescartados = normGatilhosSalvar.descartados.map(d => `- ${d.nome}: ${d.motivo}`).join('\n');
            alert(`Estes gatilhos foram descartados ao gravar:\n${listaDescartados}`);
        }
        const estagiosSalvos = estagiosEditor.habilitado ? normalizarEstagios(estagiosEditor) : null;
        const aplicarEstagios = (poder) => {
            if (estagiosSalvos) {
                poder.estagios = estagiosSalvos;
                poder.estagioAtual = limitarEstagio(poder, poder.estagioAtual ?? 1);
            } else {
                delete poder.estagios;
                delete poder.estagioAtual;
            }
        };

        // 🔢 Contadores do poder: confere o limite ANTES de gravar qualquer coisa (tudo ou nada).
        const poderExisteNaFicha = !!poderEditandoId && (fichaRef.current?.poderes || []).some(p => p && p.id === poderEditandoId);
        const previa = planejarContadoresDoPoder(fichaRef.current, poderExisteNaFicha ? poderEditandoId : null, contadoresPoder);
        if (!previa.ok) { alert(previa.erro); return; }
        let bloqueioContadores = '';

        // 🧬 Habilidade de Raça (core/racas.js): jogador não cria uma nova (só o Mestre concede); quem tem acesso é definido só pelo Mestre
        // (aqui nunca muda numa edição). O Mestre sem acesso de Raça confirma a exceção antes de gravar.
        const ehRaca = abaAtual === 'habilidadeRaca';
        let excecaoRaca = false;
        let racasAcessoRaca = [];
        if (ehRaca) {
            const existenteRaca = poderExisteNaFicha ? (fichaRef.current?.poderes || []).find(p => p && p.id === poderEditandoId) : null;
            if (!existenteRaca && !isMestre) { lerStoreRascunho()?.adicionarAviso?.(MENSAGEM_JOGADOR_NAO_CRIA_HABILIDADE_RACA, 'alerta'); return; }
            const cenarioRaca = cenarioMesaRef.current;
            racasAcessoRaca = existenteRaca ? normalizarRacasAcesso(existenteRaca.racasAcesso) : racasAcessoPadraoParaFicha(cenarioRaca, fichaRef.current);
            // Poder já existente com o jogador editando: não revalida (mudar de Raça nunca tira a habilidade).
            if (isMestre) {
                const acessoRaca = verificarAcessoHabilidadeRaca({ cenario: cenarioRaca, ficha: fichaRef.current, poder: { categoria: 'habilidadeRaca', nome: n, racasAcesso: racasAcessoRaca, racaExcecao: existenteRaca ? existenteRaca.racaExcecao : undefined }, isMestre });
                if (!acessoRaca.permitido) {
                    if (!acessoRaca.precisaConfirmarExcecao || !(await confirmarExcecaoRaca({ mensagem: acessoRaca.mensagem, nomePoder: n }))) return;
                    excecaoRaca = true;
                }
            }
        }

        // updateFicha devolve `false` quando a ficha alvo (Grimório do Mestre) não existe mais: nada foi gravado, então o rascunho NÃO pode ser apagado.
        const gravouNaFicha = updateFicha((ficha) => {
            if (!ficha.poderes) ficha.poderes = [];
            // Confere de novo contra a ficha viva (o rascunho do Immer): se não couber, o poder também não é gravado.
            const idDoPoder = poderEditandoId && ficha.poderes.some(p => p.id === poderEditandoId) ? poderEditandoId : Date.now();
            const plano = planejarContadoresDoPoder(ficha, idDoPoder, contadoresPoder);
            if (!plano.ok) { bloqueioContadores = plano.erro; return; }

            // Poder em edição que sumiu da ficha (apagado em outra aba/sync): cria um poder novo com o que foi digitado, nunca perde em silêncio.
            if (poderEditandoId && ficha.poderes.some(p => p.id === poderEditandoId)) {
                const ix = ficha.poderes.findIndex(p => p.id === poderEditandoId);
                if (ix !== -1) {
                    if (ficha.poderes[ix].nome !== n) renomearNasReferencias(ficha, 'poder', ficha.poderes[ix].id, n, ficha.poderes[ix].nome);
                    ficha.poderes[ix].nome = n;
                    ficha.poderes[ix].descricao = descSafe; 
                    ficha.poderes[ix].vertente = vertSafe; 
                    ficha.poderes[ix].elemento = elemSafe; 
                    ficha.poderes[ix].elementosAfetados = afetaSafe; 
                    ficha.poderes[ix].categoria = abaAtual;
                    if (ehRaca) { ficha.poderes[ix].racasAcesso = racasAcessoRaca; if (excecaoRaca) ficha.poderes[ix].racaExcecao = true; }
                    ficha.poderes[ix].efeitos = JSON.parse(JSON.stringify(efeitosTemp));
                    ficha.poderes[ix].efeitosPassivos = JSON.parse(JSON.stringify(efeitosTempPassivos));
                    ficha.poderes[ix].imagemUrl = urlSafe;
                    ficha.poderes[ix].dadosQtd = parseInt(dadosQtd) || 0;
                    ficha.poderes[ix].dadosFaces = parseInt(dadosFaces) || 20;
                    if (dadosExtraSalvos.length > 0) ficha.poderes[ix].dadosExtra = dadosExtraSalvos; else delete ficha.poderes[ix].dadosExtra;
                    if (Object.keys(fatoresSalvos).length > 0) ficha.poderes[ix].statusFatores = fatoresSalvos; else delete ficha.poderes[ix].statusFatores;
                    ficha.poderes[ix].custoPercentual = parseFloat(custoPercentual) || 0;
                    ficha.poderes[ix].custoPercentualMax = parseFloat(custoPercentualMax) || 0;
                    ficha.poderes[ix].semComoPoder = !!semComoPoder;
                    if (danoVerdadeiroPoder) ficha.poderes[ix].danoVerdadeiro = true; else delete ficha.poderes[ix].danoVerdadeiro;
                    aplicarSemDefesa(ficha.poderes[ix], semDefesaPoder);
                    ficha.poderes[ix].tipoAcao = tipoAcaoSalvo;
                    if (usoSalvo !== 'ligar') ficha.poderes[ix].uso = usoSalvo; else delete ficha.poderes[ix].uso;
                    // 🎯 Uso direto nunca fica ligado: se estava ligado, desliga pelo caminho de sempre (vitais e cascata).
                    if (usoSalvo === 'direto' && ficha.poderes[ix].ativa) desligarPoderNoRascunho(ficha, ficha.poderes[ix].id, { semBloqueio: true });
                    if (limiteUsos) { ficha.poderes[ix].usosMax = limiteUsos.max; ficha.poderes[ix].usosPor = limiteUsos.por; }
                    else { delete ficha.poderes[ix].usosMax; delete ficha.poderes[ix].usosPor; }
                    if (custoTurno) ficha.poderes[ix].custoPorTurno = custoTurno; else delete ficha.poderes[ix].custoPorTurno;
                    if (custoTurno && cobrarAoAtivarPoder) ficha.poderes[ix].cobrarAoAtivar = true; else delete ficha.poderes[ix].cobrarAoAtivar;
                    if (escudoLigar) ficha.poderes[ix].escudoAoLigar = escudoLigar; else delete ficha.poderes[ix].escudoAoLigar;
                    // `armado` e `mestreDesligou` não são editados no formulário e podem ter mudado na ficha viva (Mestre/dono) com o rascunho aberto:
                    // a ficha viva vence, por id de gatilho; exceto `armado` quando o editor o alterou em relação ao snapshot de abertura (aí vale o editor).
                    const gatilhosAntigos = Array.isArray(ficha.poderes[ix].gatilhos) ? ficha.poderes[ix].gatilhos : [];
                    const gatilhosComEstadoVivo = gatilhosSalvos.map((g) => {
                        const antigo = gatilhosAntigos.find(x => x && x.id === g.id);
                        if (!antigo) return g;
                        const { armado, mestreDesligou, ...resto } = g;
                        const abertura = gatilhosAberturaRef.current.find(x => x && x.id === g.id);
                        const editouArmado = !!abertura && (abertura.armado === true) !== (armado === true);
                        if (editouArmado) return { ...resto, ...(armado !== undefined ? { armado } : {}), ...(antigo.mestreDesligou ? { mestreDesligou: true } : {}) };
                        return { ...resto, ...(antigo.armado !== undefined ? { armado: antigo.armado } : {}), ...(antigo.mestreDesligou ? { mestreDesligou: true } : {}) };
                    });
                    if (gatilhosComEstadoVivo.length > 0) ficha.poderes[ix].gatilhos = gatilhosComEstadoVivo; else delete ficha.poderes[ix].gatilhos;
                    if (recargaN) ficha.poderes[ix].recargaTurnos = recargaN;
                    else { delete ficha.poderes[ix].recargaTurnos; delete ficha.poderes[ix].recargaRestante; }
                    if (reutSalva.reut) ficha.poderes[ix].reutilizacao = reutSalva.reut; else delete ficha.poderes[ix].reutilizacao;
                    ficha.poderes[ix].alcance = parseFloat(poderAlcance) || 1;
                    if (normalizarEmpurrao(poderEmpurrao)) ficha.poderes[ix].empurrao = normalizarEmpurrao(poderEmpurrao); else delete ficha.poderes[ix].empurrao;
                    const tecnicaSalva = normalizarEmpurrao(poderEmpurrao) ? normalizarTecnica(poderArremesso) : null;
                    if (tecnicaSalva) ficha.poderes[ix].arremesso = tecnicaSalva; else delete ficha.poderes[ix].arremesso;
                    if (origemSalva) ficha.poderes[ix].nasceDe = origemSalva; else delete ficha.poderes[ix].nasceDe;
                    if (requisitosSalvos.length) ficha.poderes[ix].requisitos = requisitosSalvos; else { delete ficha.poderes[ix].requisitos; delete ficha.poderes[ix].requisitosLiberados; }
                    // Ganhou um requisito que não vale agora estando ligada: desliga (e o que dependia dela).
                    acertarDependentes(ficha, desligarNaEdicao);
                    ficha.poderes[ix].area = parseFloat(poderArea) || 0;
                    ficha.poderes[ix].armaVinculada = armaSafe;
                    // 🏋️ Sem mexer no campo, fica a Maestria de agora: um Treino (core/treino.js) pode ter subido com o formulário aberto.
                    const maestriaSalva = Math.min(100, Math.max(0, parseFloat(maestriaMexida || ficha.poderes[ix].maestria === undefined ? maestriaPoder : ficha.poderes[ix].maestria) || 0));
                    if (abaAtual === 'forma') {
                        ficha.poderes[ix].maestria = maestriaSalva;
                        ficha.poderes[ix].fadigaPorUso = Math.max(0, parseFloat(fadigaPorUsoPoder) || 0);
                        delete ficha.poderes[ix].maestriaRequerida;
                    } else if (usaMaestriaRequerida(abaAtual)) {
                        // 🎓 Poderes ganharam a MESMA Maestria própria de Habilidades (pedido do
                        // usuário: paridade entre as 3 categorias) — o quanto o personagem já
                        // domina ESTE Poder específico, comparado contra maestriaRequerida (ver
                        // core/fadiga.js > calcularGanhoFadigaMaestriaInsuficiente).
                        ficha.poderes[ix].maestria = maestriaSalva;
                        ficha.poderes[ix].maestriaRequerida = Math.min(100, Math.max(0, parseFloat(maestriaRequeridaPoder) || 0));
                        delete ficha.poderes[ix].fadigaPorUso;
                    } else {
                        delete ficha.poderes[ix].maestria;
                        delete ficha.poderes[ix].maestriaRequerida;
                        delete ficha.poderes[ix].fadigaPorUso;
                    }
                    // 🗂️ Pasta: hoje disponível pra QUALQUER categoria (Formas, Habilidades e
                    // Poderes), não só Formas — pedido do usuário pra organizar o Grimório inteiro
                    // (e, por tabela, a lista de Técnicas Rápidas do Mapa) em pastas.
                    ficha.poderes[ix].pasta = normalizarPasta(pastaPoder);
                    aplicarEstagios(ficha.poderes[ix]);
                    aplicarContadoresDoPoder(ficha, idDoPoder, plano);
                }
            } else {
                const novoPoder = {
                    id: idDoPoder,
                    nome: n,
                    descricao: descSafe, 
                    vertente: vertSafe, 
                    elemento: elemSafe, 
                    elementosAfetados: afetaSafe, 
                    categoria: abaAtual,
                    ...(ehRaca ? { racasAcesso: racasAcessoRaca, ...(excecaoRaca ? { racaExcecao: true } : {}) } : {}),
                    ativa: false,
                    efeitos: JSON.parse(JSON.stringify(efeitosTemp)),
                    efeitosPassivos: JSON.parse(JSON.stringify(efeitosTempPassivos)),
                    imagemUrl: urlSafe,
                    dadosQtd: parseInt(dadosQtd) || 0,
                    dadosFaces: parseInt(dadosFaces) || 20,
                    ...(dadosExtraSalvos.length > 0 ? { dadosExtra: dadosExtraSalvos } : {}),
                    ...(Object.keys(fatoresSalvos).length > 0 ? { statusFatores: fatoresSalvos } : {}),
                    custoPercentual: parseFloat(custoPercentual) || 0,
                    custoPercentualMax: parseFloat(custoPercentualMax) || 0,
                    semComoPoder: !!semComoPoder,
                    ...(danoVerdadeiroPoder ? { danoVerdadeiro: true } : {}),
                    ...lerSemDefesa(semDefesaPoder),
                    tipoAcao: tipoAcaoSalvo,
                    ...(usoSalvo !== 'ligar' ? { uso: usoSalvo } : {}),
                    ...(limiteUsos ? { usosMax: limiteUsos.max, usosPor: limiteUsos.por } : {}),
                    ...(custoTurno ? { custoPorTurno: custoTurno } : {}),
                    ...(custoTurno && cobrarAoAtivarPoder ? { cobrarAoAtivar: true } : {}),
                    ...(escudoLigar ? { escudoAoLigar: escudoLigar } : {}),
                    ...(gatilhosSalvos.length > 0 ? { gatilhos: gatilhosSalvos } : {}),
                    ...(recargaN ? { recargaTurnos: recargaN } : {}),
                    ...(reutSalva.reut ? { reutilizacao: reutSalva.reut } : {}),
                    alcance: parseFloat(poderAlcance) || 1,
                    ...(normalizarEmpurrao(poderEmpurrao) ? { empurrao: normalizarEmpurrao(poderEmpurrao) } : {}),
                    ...(normalizarEmpurrao(poderEmpurrao) && normalizarTecnica(poderArremesso) ? { arremesso: normalizarTecnica(poderArremesso) } : {}),
                    ...(origemSalva ? { nasceDe: origemSalva } : {}),
                    ...(requisitosSalvos.length ? { requisitos: requisitosSalvos } : {}),
                    area: parseFloat(poderArea) || 0,
                    armaVinculada: armaSafe,
                    // 🗂️ Pasta: disponível pra QUALQUER categoria (ver comentário em cima, no
                    // ramo de edição) — sempre gravada, igual já era só pra Forma antes.
                    pasta: normalizarPasta(pastaPoder),
                    ...(abaAtual === 'forma' ? {
                        maestria: Math.min(100, Math.max(0, parseFloat(maestriaPoder) || 0)),
                        fadigaPorUso: Math.max(0, parseFloat(fadigaPorUsoPoder) || 0),
                    } : usaMaestriaRequerida(abaAtual) ? {
                        maestria: Math.min(100, Math.max(0, parseFloat(maestriaPoder) || 0)),
                        maestriaRequerida: Math.min(100, Math.max(0, parseFloat(maestriaRequeridaPoder) || 0))
                    } : {})
                };
                aplicarEstagios(novoPoder);
                ficha.poderes.push(novoPoder);
                aplicarContadoresDoPoder(ficha, idDoPoder, plano);
            }
        });
        if (bloqueioContadores) { alert(bloqueioContadores); return; }
        if (gravouNaFicha === false) { alert('Não foi possível gravar: o personagem aberto não existe mais. O rascunho foi mantido.'); return; }
        if (previa.avisos && previa.avisos.length > 0) alert(previa.avisos.join('\n'));

        // O poder gravado fica à vista: a pasta dele (e as pastas-mãe) abre na lista.
        abrirPastaDoPoder(abaAtual, normalizarPasta(pastaPoder));
        const chaveDoSalvamento = chaveRascunho;
        salvarFirebaseImediato().then(() => {
            // Gravou: o rascunho dessa categoria some (mesmo que o livro já tenha mudado de página/aba).
            if (chaveDoSalvamento) lerStoreRascunho()?.limparRascunhoPoder?.(chaveDoSalvamento);
            if (!chaveDoSalvamento || chaveRascunhoRef.current === chaveDoSalvamento) cancelarEdicaoPoder();
        }).catch(() => {
            alert('Erro ao sincronizar no Firebase!');
        });
    }, [nomePoder, efeitosTemp, efeitosTempPassivos, dadosQtd, descricaoPoder, updateFicha, poderEditandoId, poderVertente, poderElemento, elementosAfetados, abaAtual, imagemUrl, dadosFaces, dadosExtraPoder, statusFatoresPoder, custoPercentual, custoPercentualMax, semComoPoder, tipoAcao, usoPoder, poderAlcance, poderEmpurrao, poderArremesso, origemPoder, requisitosPoder, poderArea, armaVinculada, maestriaPoder, maestriaMexida, fadigaPorUsoPoder, maestriaRequeridaPoder, pastaPoder, estagiosEditor, usosMaxPoder, usosPorPoder, custoTurnoPoder, custoTurnoExtrasPoder, cobrarAoAtivarPoder, recargaTurnosPoder, reutilizacaoPoder, escudoPoder, gatilhosPoder, contadoresPoder, danoVerdadeiroPoder, semDefesaPoder, cancelarEdicaoPoder, salvarFirebaseImediato, chaveRascunho, abrirPastaDoPoder, isMestre, minhaFicha]);
    const salvarNovoPoder = useCallback(async () => {
        if (salvandoRef.current) return;
        salvandoRef.current = true;
        try { await salvarNovoPoderInterno(); } finally { salvandoRef.current = false; }
    }, [salvarNovoPoderInterno]);

    // 🧬 Quem tem acesso a uma Habilidade de Raça (poder.racasAcesso = ids de Raça do catálogo da mesa, core/racas.js). SÓ o Mestre/Co-Mestre muda;
    // jogador: a lista é mantida e ele é avisado. Devolve true se gravou.
    const definirRacasAcessoDoPoder = useCallback((idPoder, ids) => {
        if (!isMestre) { lerStoreRascunho()?.adicionarAviso?.(MENSAGEM_JOGADOR_NAO_EDITA_RACAS_ACESSO, 'alerta'); return false; }
        let alterou = false;
        updateFicha((ficha) => {
            const p = (ficha.poderes || []).find(po => po && po.id === idPoder);
            if (!p || !ehHabilidadeDeRaca(p)) return;
            p.racasAcesso = normalizarRacasAcesso(ids);
            alterou = true;
        });
        if (alterou) salvarFichaSilencioso();
        return alterou;
    }, [isMestre, updateFicha, salvarFichaSilencioso]);

    // 🔥 O ESCUDO ANTI-DRENAGEM (Resolve a perda acidental de energia ao Ligar a Forma) 🔥
    // `opcoes.semAoDesligar`: desligar por edição/exclusão não cobra o "ao desligar" (core/aoDesligar.js), só o desligar manual.
    const togglePoder = useCallback((id, opcoes) => {
        // 🔁 Usos limitados (core/usosPoder.js): ligar uma técnica sem usos restantes é barrado; ligar gasta 1 uso. Desligar não gasta.
        const atual = (minhaFicha.poderes || []).find(po => po && po.id === id);
        // 🎯 Uso direto em alvos (core/usoDireto.js) não liga: tem o botão Usar.
        if (atual && !atual.ativa && atual.uso === 'direto') { alert(`"${atual.nome}" é de uso direto: use o botão ⚡ Usar.`); return; }
        // 🚫 Anulada por alguém (core/anulacao.js): não liga até o próximo turno. Desligar sempre pode.
        if (atual && !atual.ativa && motivoItemAnulado(minhaFicha, 'poderes', atual)) { alert(motivoItemAnulado(minhaFicha, 'poderes', atual)); return; }
        if (atual && !atual.ativa && !podeUsar(minhaFicha, atual, cenaAtivaId)) {
            alert(`"${atual.nome}" já usou todos os usos (${descreverUsos(minhaFicha, atual, cenaAtivaId)}). Eles voltam ao ${limiteDeUsos(atual).por === 'cena' ? 'trocar de cena ou descansar' : 'descansar'}.`);
            return;
        }
        // ⏳ Recarga em turnos (core/recargaPoder.js): ligar de novo só depois de esperar; ligar inicia a contagem.
        if (atual && !atual.ativa && emRecarga(atual)) { alert(mensagemRecarga(atual)); return; }
        // ⛔ Energia bloqueada depois de outra Habilidade (core/bloqueioDepois.js): o que gasta essa energia para ficar ligado não liga.
        const bloqueioEnergia = atual && !atual.ativa ? motivoCustosBloqueados(minhaFicha, lerCustosPorTurno(atual.custoPorTurno).custos) : '';
        if (bloqueioEnergia) { alert(`"${atual.nome}" não liga. ${bloqueioEnergia}`); return; }
        // 🔒 Habilidade de Raça bloqueada (não despertou / Domínio insuficiente): não liga. Desligar sempre pode.
        if (atual && !atual.ativa) {
            const bloq = poderBloqueado(cenarioMesaRef.current, minhaFicha, atual);
            if (bloq.bloqueado) { alert(`"${atual.nome}" está bloqueada. ${poderBloqueadoParaDono(cenarioMesaRef.current, minhaFicha, atual, useStore.getState().isMestre).motivo}`); return; }
            // 🌳 Requisitos (core/requisitosHabilidade.js): Forma/Habilidade ligada, arma, Pacto... Sem eles, não liga.
            const req = avaliarRequisitos(minhaFicha, atual, cenarioMesaRef.current);
            if (!req.ok) { alert(textoFaltaRequisitos(atual, req)); return; }
        }
        // 🎲 Teste para ligar (core/testeAtivar.js): rola fora do rascunho para o Immer não rolar de novo.
        const semEnergia = atual && !atual.ativa ? faltaEnergiaParaLigar(minhaFicha, atual) : '';
        if (semEnergia) { alert(semEnergia); return; } // sem energia nem rola: a tentativa não se perde
        const teste = atual && !atual.ativa ? rolarTesteAtivar(minhaFicha, atual) : null;
        let testeValeu = false;
        // 💥 Ao desligar à mão (core/aoDesligar.js): rola os dados fora do rascunho para o dano não se repetir se o Immer reexecutar.
        const danoAoDesligar = atual && atual.ativa && !(opcoes && opcoes.semAoDesligar) ? rolarAoDesligar(atual) : 0;
        // 🔀 Quem sai na troca de grupo (core/grupoExclusivo.js) desliga como se fosse à mão: o dano ao desligar também rola aqui fora.
        const danosDaTroca = atual && !atual.ativa ? Object.fromEntries(ligadosDoMesmoGrupo(minhaFicha, atual).map(x => [String(x.id), rolarAoDesligar(x)])) : {};
        // Dano realmente aplicado no rascunho (o clique pode chegar com `minhaFicha` velho): só ele vai para o Feed.
        let danoAplicado = 0;
        const textosGatilhosDesligar = [];
        let semEspacoEscudo = '';
        let textoAtivacao = '';
        let faltouAtivacao = '';
        let gastosAtivacao = [];
        let textosBloqueio = [];
        let desligadosEmCascata = [];
        let trocados = [];
        let guardadas = [];
        updateFicha((ficha) => {
            if (!ficha.poderes) return;
            const p = ficha.poderes.find(po => po.id === id);
            if (!p) return;
            // 🌳 Confere os requisitos também no RASCUNHO (o clique pode chegar com `minhaFicha` velho).
            if (!p.ativa && !avaliarRequisitos(ficha, p, cenarioMesaRef.current).ok) return;
            if (!p.ativa && p.uso === 'direto') return; // 🎯 uso direto nunca liga (core/usoDireto.js)

            // 1. Antes de ligar/desligar, capturamos os Máximos ESTÁVEIS de cada barra.
            const oldM = capturarMaximosAtuais(ficha);
            const equipadoAntes = fotoDoEquipado(ficha);

            // 🔁 Confere os usos também no RASCUNHO: o check de fora usa o último render e pode estar desatualizado (clique duplo, snapshot remoto).
            if (!p.ativa && !podeUsar(ficha, p, cenaAtivaId)) return;
            if (!p.ativa && emRecarga(p)) return;
            if (!p.ativa && motivoCustosBloqueados(ficha, lerCustosPorTurno(p.custoPorTurno).custos)) return;
            if (!p.ativa && poderBloqueado(cenarioMesaRef.current, ficha, p).bloqueado) return;

            // 🎲 Falhou no teste: não liga e não gasta energia nem uso.
            testeValeu = !p.ativa && !!teste;
            if (testeValeu && !teste.passou) { registrarFalhaAoAtivar(ficha, p); return; }

            // 💥 Custo na ativação (opção do Poder `cobrarAoAtivar`, core/custoPorTurno.js): cobra uma vez ao LIGAR; sem energia, não liga.
            if (!p.ativa) {
                const cobranca = cobrarCustoDeAtivacao(ficha, p);
                if (!cobranca.ok) { faltouAtivacao = cobranca.texto; return; }
                textoAtivacao = cobranca.texto;
                gastosAtivacao = cobranca.gastos;
            }

            // 2. Mudamos o status da forma (o que engatilha o novo Máximo de Status)
            p.ativa = !p.ativa;
            if (p.ativa) { gastarUso(ficha, p, cenaAtivaId); iniciarRecarga(p); }
            anotarAlvoDaArea(p, lerStoreRascunho()?.alvoSelecionado); // 📍 área fixa "no alvo"
            // 🛡️ Escudo do Poder (escudoAoLigar): cria ao ligar, remove ao desligar (core/escudos.js).
            if (p.ativa && normalizarEscudoAoLigar(p.escudoAoLigar) && !sincronizarEscudoDoPoder(ficha, p, true)) semEspacoEscudo = p.nome;
            else if (!p.ativa) sincronizarEscudoDoPoder(ficha, p, false);
            // ⛔ O preço de depois (core/bloqueioDepois.js). Desligar por edição/exclusão não cobra.
            if (!p.ativa && !(opcoes && opcoes.semAoDesligar)) iniciarBloqueioDepois(ficha, p);

            // 3. Re-escala "atual" de cada barra pra manter a MESMA % no novo Máximo. (Nada se gasta!)
            rescalarVitaisProporcional(ficha, oldM);
            // 💥 Zenkai: a energia paga ao ativar entra no gasto (só com combate ativo, como o custo por turno).
            if (gastosAtivacao.length > 0 && Number(ficha.iniciativa) > 0) registrarGastoDeEnergia(ficha, { drenos: gastosAtivacao });
            // 🌳 Desligou: o que exigia ESTE ligado desliga junto (em cascata).
            // 🔀 Ligou: os outros do mesmo grupo desligam (core/grupoExclusivo.js).
            if (p.ativa) {
                trocados = desligarOutrosDoGrupo(ficha, p);
                // A troca pode ter aberto vaga para o escudo.
                if (p.ativa && semEspacoEscudo && trocados.length > 0 && sincronizarEscudoDoPoder(ficha, p, true)) semEspacoEscudo = '';
                textosBloqueio = trocados.filter(t => !t.secreta).map(t => textoBloqueioIniciado(ficha.poderes.find(x => x && String(x.id) === t.id), meuNome)).filter(Boolean);
                trocados.forEach((t) => {
                    if (danosDaTroca[t.id] > 0) t.dano = aplicarDanoEmSiMesmo(ficha, danosDaTroca[t.id], { nome: meuNome, cenaId: cenaAtivaId, textos: textosGatilhosDesligar, fatorVida: fatorDaFicha(ficha) });
                    try { dispararEventoNaFicha(ficha, { tipo: 'poderDesligou', poderId: t.id }, { cenaId: cenaAtivaId, nome: meuNome }).textos.forEach(x => textosGatilhosDesligar.push(x)); } catch (e) { console.error('Gatilhos da troca de grupo falharam', e); }
                });
            }
            if (!p.ativa) {
                const semBloqueio = !!(opcoes && opcoes.semAoDesligar);
                desligadosEmCascata = acertarDependentes(ficha, semBloqueio ? desligarNaEdicao : desligarSemCascata).nomes;
                if (!semBloqueio) textosBloqueio = ficha.poderes.filter(x => x && !x.ativa && (x.id === p.id || desligadosEmCascata.includes(x.nome))).map(x => textoBloqueioIniciado(x, meuNome)).filter(Boolean);
            }
            guardadas = guardadasDesde(equipadoAntes, ficha); // 📜 acabou o que suspendia o contrato da Arma Espiritual
            if (danoAoDesligar > 0 && !p.ativa) danoAplicado = aplicarDanoEmSiMesmo(ficha, danoAoDesligar, { nome: meuNome, cenaId: cenaAtivaId, textos: textosGatilhosDesligar, fatorVida: fatorDaFicha(ficha) });
            // 🔔 Gatilhos poderLigou / poderDesligou (core/gatilhos.js).
            // Desligar por edição/exclusão (semAoDesligar) não é um desligar "de verdade": não dispara gatilhos.
            if (p.ativa || !(opcoes && opcoes.semAoDesligar)) {
                try { dispararEventoNaFicha(ficha, { tipo: p.ativa ? 'poderLigou' : 'poderDesligou', poderId: String(id) }, { cenaId: cenaAtivaId, nome: meuNome }).textos.forEach(t => textosGatilhosDesligar.push(t)); } catch (e) { console.error('Gatilho de Poder falhou', e); }
            }
        });

        if (faltouAtivacao) { alert(faltouAtivacao); return; }
        salvarFichaSilencioso();
        if (testeValeu) enviarParaFeed({ tipo: 'skill', nome: meuNome, nomeTeste: `Ligar ${atual.nome}`, atributoAlvo: 'ativar', total: teste.total, detalheCalc: `${teste.rotulo}: dado ${teste.dado}, precisava de ${teste.cd}. ${teste.passou ? 'Ligou.' : 'Não ligou.'}` });
        if (testeValeu && !teste.passou) alert(`"${atual.nome}" não ligou: tirou ${teste.total} e precisava de ${teste.cd}.${Number(minhaFicha.iniciativa) > 0 ? ' Dá para tentar de novo no próximo turno.' : ''}`);
        if (textoAtivacao) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔋 ${textoAtivacao}` });
        if (semEspacoEscudo) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🛡️ Sem espaço para o escudo de ${semEspacoEscudo}` });
        if (textosGatilhosDesligar.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${textosGatilhosDesligar.join(' · ')}` });
        const trocadosNoFeed = trocados.filter(t => !t.secreta);
        if (trocadosNoFeed.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔀 ${meuNome} trocou: desligou ${trocadosNoFeed.map(t => t.nome).join(', ')}` });
        trocados.filter(t => t.dano > 0).forEach(t => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `💥 ${t.secreta ? 'Uma Habilidade' : t.nome} ao desligar causou ${t.dano.toLocaleString('pt-BR')} de dano em ${meuNome}` }));
        if (guardadas.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `📜 O contrato voltou a valer: ${meuNome} guardou ${guardadas.join(', ')}` });
        if (desligadosEmCascata.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🌳 Desligou junto (dependia de ${atual ? atual.nome : 'outra Habilidade'}): ${desligadosEmCascata.join(', ')}` });
        if (textosBloqueio.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: textosBloqueio.join(' · ') });
        if (danoAplicado > 0 && atual) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `💥 ${atual.nome} ao desligar causou ${danoAplicado.toLocaleString('pt-BR')} de dano em ${meuNome}` });
    }, [minhaFicha, cenaAtivaId, meuNome, updateFicha, salvarFichaSilencioso]);

    // 🪜 Sobe/desce o estágio (core/estagios.js). Ativa, a técnica muda os máximos na hora — mesmo
    // travamento de vitais do liga/desliga, pra trocar de estágio nunca drenar Vida/Energia.
    // 🔔 O Mestre liga/desliga um gatilho do Poder (campo mestreDesligou: enquanto verdadeiro o gatilho é ignorado).
    // `formaId` (opcional): o gatilho é da Forma (criado pelo importador), não do Poder.
    // 🌳 O Mestre libera (ou volta a exigir) os requisitos de uma Habilidade. Voltar a exigir desliga o que ficou sem requisito.
    const liberarRequisitosPoder = useCallback((poderId, liberar) => {
        if (!isMestre) return;
        updateFicha((ficha) => {
            const p = (ficha.poderes || []).find(po => po && String(po.id) === String(poderId));
            if (!p) return;
            if (liberar) p.requisitosLiberados = true;
            else { delete p.requisitosLiberados; acertarDependentes(ficha, desligarNaEdicao); }
        });
        salvarFichaSilencioso();
    }, [isMestre, updateFicha, salvarFichaSilencioso]);

    const alternarGatilhoMestre = useCallback((poderId, gatilhoId, formaId = null, configId = null) => {
        if (!isMestre) return; // além de a UI só mostrar o botão ao Mestre
        updateFicha((ficha) => {
            const p = (ficha.poderes || []).find(po => po && po.id === poderId);
            const g = achaGatilhoDoPoder(p, gatilhoId, formaId, configId);
            if (!g) return;
            if (g.mestreDesligou) delete g.mestreDesligou; else g.mestreDesligou = true;
        });
        salvarFichaSilencioso();
    }, [isMestre, updateFicha, salvarFichaSilencioso]);

    // 🔔 Modo opcional: o DONO e o MESTRE armam/desarmam um gatilho (campo `armado` NO PRÓPRIO gatilho do Poder; persiste, o descanso não mexe).
    // updateFicha do useFichaAtiva já roteia para a ficha que o Mestre abriu.
    const alternarArmadoGatilho = useCallback((poderId, gatilhoId, formaId = null, configId = null) => {
        updateFicha((ficha) => {
            const p = (ficha.poderes || []).find(po => po && po.id === poderId);
            const g = achaGatilhoDoPoder(p, gatilhoId, formaId, configId);
            if (!g || g.modo !== 'opcional') return;
            g.armado = g.armado !== true;
        });
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    // 🔔 O Mestre FORÇA o gatilho agora: executa as ações ignorando evento, condições, armado e o limite de usos (não gasta o limite). O feed diz "forçado pelo Mestre".
    const forcarGatilhoMestre = useCallback((poderId, gatilhoId, formaId = null, configId = null) => {
        if (!isMestre) return;
        const p = (minhaFicha?.poderes || []).find(po => po && po.id === poderId);
        const g = achaGatilhoDoPoder(p, gatilhoId, formaId, configId);
        if (!g) return;
        if (!window.confirm(`Forçar o disparo de "${g.nome}" agora? Ele ignora as condições e o limite de usos.`)) return;
        const rng = rngPreSorteado();
        let r = null;
        try { updateFicha((ficha) => { rng.reiniciar(); r = forcarGatilhoNaFicha(ficha, poderId, gatilhoId, { cenaId: cenaAtivaId, nome: meuNome, rng, formaId, configId }); }); } catch (e) { console.error('Forçar gatilho falhou', e); return; }
        if (!r || !r.achou) return;
        salvarFichaSilencioso();
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${r.textos.join(' · ')}` });
    }, [isMestre, minhaFicha, updateFicha, salvarFichaSilencioso, cenaAtivaId, meuNome]);

    const mudarEstagioPoder = useCallback((id, novoEstagio) => {
        updateFicha((ficha) => { definirEstagio(ficha, id, novoEstagio); });
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    const editarPoder = useCallback((id) => {
        const p = (minhaFicha?.poderes || []).find(po => po.id === id);
        if (!p) return;

        const categoria = categoriaDoPoderFicha(p);
        const rascunho = rascunhoDoPoder(p, minhaFicha?.contadores);
        const outraCategoria = !!chaveRascunho && categoria !== abaAtual;

        if (outraCategoria) {
            // O que será sobrescrito é o rascunho da categoria de DESTINO: confirma com base nele.
            const existente = lerStoreRascunho()?.rascunhosPoder?.[chaveRascunhoPoder(meuNome, categoria)];
            if (existente && (rascunhoTemAlteracao(existente, minhaFicha?.poderes, minhaFicha?.contadores) || (existente.poderEditandoId === p.id && rascunhoDifere(existente, rascunho)))
                && !window.confirm('Já existe um rascunho em andamento na aba "' + (ROTULO_CATEGORIA[categoria] || categoria) + '". Ele será substituído pelo conteúdo salvo de "' + p.nome + '". Continuar?')) return;
        } else if (poderEditandoId !== p.id && temAlteracaoNaoGravada() && !window.confirm('Há um rascunho em andamento neste formulário. Descartá-lo para reescrever "' + p.nome + '"?')) {
            return;
        }

        abrirPastaDoPoder(categoria, normalizarPasta(p.pasta));
        if (p.ativa) {
            togglePoder(id, { semAoDesligar: true });
            alert(`A técnica [${p.nome}] foi DESATIVADA temporariamente para edição.`);
        }

        if (outraCategoria) {
            // Outra categoria: deixa o rascunho pronto na chave dela; ao trocar de aba ele é carregado.
            lerStoreRascunho()?.setRascunhoPoder?.(chaveRascunhoPoder(meuNome, categoria), rascunho);
            setAbaAtual(categoria);
        } else {
            setAbaAtual(categoria);
            aplicarRascunho(rascunho);
        }

        if (formRef.current && typeof formRef.current.scrollIntoView === 'function') formRef.current.scrollIntoView({ behavior: 'smooth' });
    }, [minhaFicha, poderEditandoId, temAlteracaoNaoGravada, chaveRascunho, abaAtual, meuNome, aplicarRascunho, togglePoder, abrirPastaDoPoder]);

    // ===== 🔢 Contadores deste poder (core/contadores.js) =====
    // Ficam no rascunho (contadoresPoder) e só são gravados em ficha.contadores junto com o poder (salvarNovoPoder).
    const planoContadores = useMemo(() => planejarContadoresDoPoder(minhaFicha, poderEditandoId, contadoresPoder), [minhaFicha, poderEditandoId, contadoresPoder]);
    const limiteContadoresCheio = planoContadores.total >= LIMITE_CONTADORES;
    const contadoresAvulsosDaFicha = useMemo(() => {
        const noRascunho = new Set(contadoresPoder.map(c => String(c.id)));
        return contadoresAvulsos(minhaFicha).filter(c => !noRascunho.has(String(c.id)));
    }, [minhaFicha, contadoresPoder]);
    // O que o editor de gatilhos oferece: os da ficha (menos os deste poder, que vêm do rascunho) + os do rascunho, todos com o id definitivo.
    const contadoresParaGatilhos = useMemo(() => {
        const meusNaFicha = new Set(contadoresDoPoder(minhaFicha, poderEditandoId).map(c => String(c.id)));
        const noRascunho = new Set(contadoresPoder.map(c => String(c.id)));
        return [...listaDeContadores(minhaFicha).filter(c => !meusNaFicha.has(String(c.id)) && !noRascunho.has(String(c.id))), ...contadoresPoder];
    }, [minhaFicha, poderEditandoId, contadoresPoder]);
    const adicionarContadorPoder = useCallback((dados) => {
        const novo = normalizarContadorRascunho({ ...dados, id: novoIdContador() });
        if (!novo || limiteContadoresCheio) return false;
        setContadoresPoder(prev => [...prev, novo]);
        return true;
    }, [limiteContadoresCheio]);
    const atualizarContadorPoder = useCallback((id, patch) => {
        setContadoresPoder(prev => prev.map(c => (String(c.id) === String(id) ? (normalizarContadorRascunho({ ...c, ...patch, id: c.id }) || c) : c)));
    }, []);
    const vincularContadorPoder = useCallback((id) => {
        const c = contadoresAvulsos(minhaFicha).find(x => String(x.id) === String(id));
        const n = c ? normalizarContadorRascunho(c) : null;
        if (!n) return false;
        setContadoresPoder(prev => (prev.some(x => String(x.id) === String(id)) ? prev : [...prev, n]));
        return true;
    }, [minhaFicha]);
    // Remover pede confirmação quando algum gatilho usa o contador: os gatilhos DESTE poder (no rascunho) são removidos junto;
    // os de outros poderes não são tocados e ficam listados no aviso.
    const removerContadorPoder = useCallback((id) => {
        const c = contadoresPoder.find(x => String(x.id) === String(id));
        if (!c) return;
        const nosMeus = referenciasDoContador(gatilhosPoder, id);
        const emOutros = [];
        (minhaFicha?.poderes || []).forEach((po) => {
            if (!po || po.id === poderEditandoId) return;
            referenciasDoContador(po, id).forEach(g => emOutros.push(`"${g.nome || 'gatilho'}" (em ${po.nome || 'outro poder'})`));
        });
        if (nosMeus.length > 0 || emOutros.length > 0) {
            const lista = [...nosMeus.map(g => `"${g.nome || 'gatilho'}"`), ...emOutros].join(', ');
            const aviso = `O contador "${c.nome}" é usado por: ${lista}.
`
                + (nosMeus.length > 0 ? 'Os gatilhos deste poder que o usam serão removidos do formulário. ' : '')
                + (emOutros.length > 0 ? 'Os de outros poderes não são alterados e vão parar de funcionar até você escolher outro contador neles. ' : '')
                + 'Remover mesmo assim?';
            if (!window.confirm(aviso)) return;
        }
        if (nosMeus.length > 0) setGatilhosPoder(prev => semReferenciasDoContador(prev, id));
        setContadoresPoder(prev => prev.filter(x => String(x.id) !== String(id)));
    }, [contadoresPoder, gatilhosPoder, minhaFicha, poderEditandoId]);
    // 📈 Construtor de Progressão em combate: acrescenta gatilhos + contadores ao RASCUNHO (nada vai para a ficha até "Gravar").
    // `ctxProgressao` dá ao construtor os ids já usados (para não colidir) e os números para checar os limites.
    const ctxProgressao = useMemo(() => ({
        idsGatilhos: gatilhosPoder.map(g => g && g.id).filter(Boolean),
        idsContadores: listaDeContadores(minhaFicha).map(c => c.id).concat(contadoresPoder.map(c => c.id)),
        existentes: { gatilhos: gatilhosPoder.length, contadores: planoContadores.total },
    }), [gatilhosPoder, minhaFicha, contadoresPoder, planoContadores]);
    const adicionarProgressaoRascunho = useCallback((resultado) => {
        const conf = conferirLimitesProgressao(resultado, ctxProgressao.existentes);
        if (!conf.ok) return conf;
        // Duplicados são filtrados DENTRO do updater (estado mais novo); um contador que já existe com o mesmo id é reutilizado (os gatilhos citam esse id).
        setContadoresPoder(prev => {
            const idsC = new Set(prev.map(c => String(c.id)));
            return [...prev, ...resultado.contadores.filter(c => !idsC.has(String(c.id)))];
        });
        setGatilhosPoder(prev => [...prev, ...resultado.gatilhos]);
        return conf;
    }, [ctxProgressao]);
    // +1/−1 no contador JÁ gravado (cartão do poder e resumo da Ficha). Dono da ficha e Mestre editam; jogador não edita ficha alheia.
    const podeEditarContadores = souEuMesmo || isMestre;
    const mudarContadorDoPoder = useCallback((id, delta) => {
        if (!podeEditarContadores) return;
        updateFicha((f) => { mudarContador(f, id, delta); });
        salvarFichaSilencioso();
    }, [podeEditarContadores, updateFicha, salvarFichaSilencioso]);

    const deletarPoder = useCallback((id) => {
        if (!window.confirm('Tem certeza que deseja rasgar esta página permanentemente?')) return;
        const p = (minhaFicha?.poderes || []).find(po => po.id === id);
        if (p && p.ativa) togglePoder(id, { semAoDesligar: true });

        updateFicha((ficha) => { ficha.poderes = (ficha.poderes || []).filter(po => po.id !== id); acertarDependentes(ficha, desligarNaEdicao); });
        salvarFichaSilencioso();
    }, [minhaFicha, togglePoder, updateFicha, salvarFichaSilencioso]);

    // 📦 Arrastar um cartão para outra categoria (aba) ou pasta, ou "Mover para..." no Gerenciar (core/moverPoder.js).
    // destino: { categoria?, pasta? } (pasta undefined = automática). `abrir`: troca para a aba de destino e abre a pasta.
    const moverPoder = useCallback((id, destino = {}, { abrir = true } = {}) => {
        const st = lerStoreRascunho();
        const p = (fichaRef.current?.poderes || []).find(po => po && String(po.id) === String(id));
        if (!p) return false;
        // O formulário grava a categoria da aba aberta: mover o item que está sendo reescrito (nesta aba ou no rascunho de
        // qualquer outra categoria) desfaria a troca ao gravar.
        const editandoEmAlgumRascunho = CATEGORIAS_PODER.some(c => {
            const r = st?.rascunhosPoder?.[chaveRascunhoPoder(meuNome, c.id)];
            return r && r.poderEditandoId != null && String(r.poderEditandoId) === String(id);
        });
        if ((poderEditandoId != null && String(poderEditandoId) === String(id)) || editandoEmAlgumRascunho) { st?.adicionarAviso?.(`Termine ou cancele a edição de "${p.nome}" antes de movê-lo.`, 'alerta'); return false; }
        const previa = motivoNaoMover(fichaRef.current, p, destino.categoria || categoriaDoPoderFicha(p), { isMestre });
        if (previa) { st?.adicionarAviso?.(previa, 'alerta'); return false; }
        const racasPadrao = racasAcessoPadraoParaFicha(cenarioMesaRef.current, fichaRef.current);
        const origem = categoriaDoPoderFicha(p);
        // Trocar de categoria com o item ligado mudaria regras no meio (Forma ativa gera Fadiga): desliga antes, pagando o
        // que desligar custa (dano ao desligar, bloqueio, gatilhos), para mover não virar um jeito de desligar de graça.
        // O id do arrasto chega em texto: usa o do próprio item (togglePoder compara com ===).
        const destinoCat = destino.categoria ? idCategoriaPoder(destino.categoria) : origem;
        if (p.ativa && destinoCat && destinoCat !== origem) togglePoder(p.id);
        let res = null;
        updateFicha((ficha) => { res = moverPoderNaFicha(ficha, p.id, destino, { isMestre, racasPadrao }); });
        if (!res || !res.ok) { if (res?.motivo) st?.adicionarAviso?.(res.motivo, 'alerta'); return false; }
        if (!res.mudou) return true;
        salvarFichaSilencioso();
        st?.adicionarAviso?.(textoMovido(p.nome, res, res.categoria !== origem), 'info');
        if (abrir) {
            if (res.categoria !== (idCategoriaPoder(abaAtual) || abaAtual)) trocarAba(res.categoria);
            abrirPastaDoPoder(res.categoria, res.pasta);
        }
        return true;
    }, [poderEditandoId, meuNome, isMestre, updateFicha, salvarFichaSilencioso, abaAtual, trocarAba, abrirPastaDoPoder, togglePoder]);

    const vincularArmaAoPoder = useCallback((poderId, armaId) => {
        updateFicha((ficha) => {
            if (!ficha.poderes) return;
            const p = ficha.poderes.find(po => po.id === poderId);
            if (p) p.armaVinculada = armaId;
        });
        setVincularAberto(null);
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    // 🔥 ESCUDOS ANTI-DRENAGEM NO EDITOR DE SUB-FORMAS 🔥
    const salvarFormaPoder = useCallback((poderId, forma) => {
        updateFicha((ficha) => {
            const p = (ficha.poderes || []).find(po => po.id === poderId);
            if (!p) return;

            const oldM = capturarMaximosAtuais(ficha);

            if (!p.formas) p.formas = [];
            const ix = p.formas.findIndex(f => f.id === forma.id);
            if (ix !== -1) {
                p.formas[ix] = forma;
            } else {
                p.formas.push(forma);
            }

            rescalarVitaisProporcional(ficha, oldM);
        });
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    const deletarFormaPoder = useCallback((poderId, formaId) => {
        updateFicha((ficha) => {
            const p = (ficha.poderes || []).find(po => po.id === poderId);
            if (!p) return;

            const oldM = capturarMaximosAtuais(ficha);

            p.formas = (p.formas || []).filter(f => f.id !== formaId);
            if (p.formaAtivaId === formaId) p.formaAtivaId = null;

            rescalarVitaisProporcional(ficha, oldM);
        });
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    // formaId null = desativa a Forma (e zera o modo); configId escolhe o modo ativo.
    const ativarFormaPoder = useCallback((poderId, formaId, configId = null) => {
        updateFicha((ficha) => {
            const p = (ficha.poderes || []).find(po => po.id === poderId);
            if (!p) return;

            const oldM = capturarMaximosAtuais(ficha);

            // Pedir a MESMA forma (e configuração) já ativa desliga; `formaId` nulo também desliga.
            const jaAtiva = formaId && p.formaAtivaId === formaId && (!configId || (p.configAtivaId || null) === configId);
            p.formaAtivaId = jaAtiva ? null : (formaId || null);
            p.configAtivaId = p.formaAtivaId ? (configId || null) : null;

            rescalarVitaisProporcional(ficha, oldM);
        });
        salvarFichaSilencioso();
    }, [updateFicha, salvarFichaSilencioso]);

    const armasEquipadas = useMemo(() => (minhaFicha?.inventario || []).filter(i => i.tipo === 'arma' && i.equipado), [minhaFicha]);
    const poderesGlobais = minhaFicha?.poderes || [];
    const passivas = minhaFicha?.passivas || [];

    const itensFiltrados = useMemo(() => {
        return poderesGlobais.filter(p => {
            // Categoria desconhecida cai em Habilidades (core/categoriasPoder.js): nada some da lista.
            return categoriaDoPoderFicha(p) === (idCategoriaPoder(abaAtual) || abaAtual.toLowerCase());
        });
    }, [poderesGlobais, abaAtual]);

    // 🗂️ Pastas existentes pra sugestão (datalist) no campo Pasta do editor — olha pra TODOS os
    // poderes (Formas, Habilidades e Poderes), não só Formas, já que a Pasta deixou de ser
    // exclusiva de Forma (ver salvarNovoPoder acima).
    const pastasExistentes = useMemo(() => {
        // Inclui as pastas-mãe de cada caminho ("A/B" traz "A" e "A/B") — core/pastas.js.
        return listarCaminhosPastas(poderesGlobais);
    }, [poderesGlobais]);

    // 🗂️ Renomeia (ou remove, se pastaNova vier vazia) uma pasta nos poderes que a usam — nome
    // mantido (renomearPastaForma) por compatibilidade com quem já chama esta função, mas não é
    // mais exclusiva de Forma. `categoria` (opcional) escopa a operação só aos poderes DAQUELA
    // categoria — a UI (PoderesSubComponents.jsx > renomearOuRemoverPasta) sempre passa a aba
    // atual, pra renomear uma pasta na aba Habilidades nunca afetar sem querer uma Forma ou Poder
    // que reusa o mesmo nome de pasta. Omitir `categoria` (ex: chamada direta em testes/scripts)
    // continua renomeando em TODAS as categorias, comportamento original desta função.
    const renomearPastaForma = useCallback((pastaAntiga, pastaNova, categoria) => {
        const novaLimpa = normalizarPasta(pastaNova);
        const catAlvo = categoria ? (idCategoriaPoder(categoria) || categoria.toLowerCase()) : null;
        updateFicha((ficha) => {
            (ficha.poderes || []).forEach(p => {
                if (!p) return;
                if (catAlvo && categoriaDoPoderFicha(p) !== catAlvo) return;
                // Renomear/mover uma pasta leva as subpastas junto (core/pastas.js > renomearCaminhoPasta).
                const atual = (p.pasta || '').trim();
                const nova = renomearCaminhoPasta(atual, pastaAntiga, novaLimpa);
                if (nova !== atual) p.pasta = nova;
            });
        });
        salvarFichaSilencioso();
        // A pasta renomeada/movida mantém o estado aberto/fechado (e as subpastas também); a apagada perde a chave.
        if (categoria) {
            const atuais = pastasAbertas || {};
            const novas = migrarChavesPastasAbertas(atuais, categoria, pastaAntiga, novaLimpa);
            const fechar = Object.keys(atuais).filter(c => atuais[c] && !novas[c]);
            const abrir = Object.keys(novas).filter(c => !atuais[c]);
            if (fechar.length) definirPastasAbertas(fechar, false);
            if (abrir.length) definirPastasAbertas(abrir, true);
        }
    }, [updateFicha, salvarFichaSilencioso, pastasAbertas, definirPastasAbertas]);

    const relatorioAuditoria = useMemo(() => {
        const nomesProps = { mbase: 'MULT BASE (x)', mgeral: 'MULT GERAL (x)', mformas: 'MULT FORMA (x)', mabs: 'MULT ABSOLUTO (x)', munico: 'MULT UNICO (x)', base: 'VALOR BRUTO (+)' };
        const mapaEfeitos = { mbase: [], mgeral: [], mformas: [], mabs: [], munico: [], base: [], especial: [] };

        const coletarEfeitos = (nome, efeitos) => {
            if (!efeitos) return;
            efeitos.forEach(ef => {
                const txt = { nome, atributo: ef.atributo, valor: ef.valor };
                if (mapaEfeitos[ef.propriedade]) mapaEfeitos[ef.propriedade].push(txt);
                else mapaEfeitos.especial.push(txt);
            });
        };

        poderesGlobais.forEach(p => { if (p && p.efeitosPassivos) coletarEfeitos(p.nome, p.efeitosPassivos); });
        passivas.forEach(p => { if (p && p.efeitos) coletarEfeitos(p.nome, p.efeitos); });

        let hasContent = false;
        const sections = [];
        for (const prop in nomesProps) {
            if (mapaEfeitos[prop].length > 0) {
                hasContent = true;
                sections.push(
                    <div key={prop} style={{ marginBottom: 6 }}>
                        <strong>{nomesProps[prop]}:</strong>{' '}
                        {mapaEfeitos[prop].map((t, i) => (
                            <span key={i}>
                                {i > 0 && <strong> + </strong>}
                                <span>{t.nome}</span>
                                <span style={{ opacity: 0.6, fontStyle: 'italic' }}> ({(t.atributo || '').toUpperCase()}: {t.valor})</span>
                            </span>
                        ))}
                    </div>
                );
            }
        }
        if (mapaEfeitos.especial.length > 0) {
            hasContent = true;
            sections.push(
                <div key="especial" style={{ marginBottom: 6 }}>
                    <strong>OUTROS EFEITOS:</strong>{' '}
                    {mapaEfeitos.especial.map((t, i) => (
                        <span key={i}>
                            {i > 0 && <strong> + </strong>}
                            <span>{t.nome}</span>
                            <span style={{ opacity: 0.6, fontStyle: 'italic' }}> ({(t.atributo || '').toUpperCase()}: {t.valor})</span>
                        </span>
                    ))}
                </div>
            );
        }
        if (!hasContent) return null;
        return sections;
    }, [poderesGlobais, passivas]);

    const getAtualVital = useCallback((key) => {
        if (!minhaFicha) return 0;
        const max = getMaximo(minhaFicha, key);
        if (minhaFicha[key] && minhaFicha[key].atual !== undefined) return minhaFicha[key].atual;
        return max;
    }, [minhaFicha]);

    const curMana = getAtualVital('mana');
    const curAura = getAtualVital('aura');
    const curChakra = getAtualVital('chakra');
    const energiaElemental = curMana + curAura + curChakra;
    const danoBruto = minhaFicha?.dano?.danoBruto || 0;

    const dispararAtaque = useCallback((poder) => {
        // 🔒 Habilidade de Raça bloqueada não é usada em ataque/dano/custo.
        const bloqueioRaca = poderBloqueado(cenarioMesaRef.current, minhaFicha, poder);
        if (bloqueioRaca.bloqueado) { alert(`"${poder.nome}" está bloqueada. ${poderBloqueadoParaDono(cenarioMesaRef.current, minhaFicha, poder, useStore.getState().isMestre).motivo}`); return; }
        const reqDisparo = avaliarRequisitos(minhaFicha, poder, cenarioMesaRef.current);
        if (!reqDisparo.ok) { alert(textoFaltaRequisitos(poder, reqDisparo)); return; }
        let custoFinalPerc = poder.custoPercentual || 0;
        const vertenteLower = (poder.vertente || '').toLowerCase();
        const isHabilidadeElemental = vertenteLower.includes('elemental');
        const multOvercharge = isHabilidadeElemental ? calcularMultiplicadorOvercharge(minhaFicha, poder.elemento) : 2;
        const overchargeGeraFadiga = isHabilidadeElemental && overchargeAtivo;

        if (isHabilidadeElemental) {
            custoFinalPerc = overchargeAtivo ? ((parseFloat(poder.custoPercentual) || 0) * multOvercharge) : 0;
        }

        // ⛔ O disparo gasta Mana, Aura e Chakra: com uma delas bloqueada (core/bloqueioDepois.js), não dispara.
        const bloqueioDisparo = motivoCustosBloqueados(minhaFicha, ['mana', 'aura', 'chakra'].map(energia => ({ energia, valor: custoFinalPerc })));
        if (bloqueioDisparo) { alert(bloqueioDisparo); return; }

        // 🎓 Maestria insuficiente gera Fadiga instantânea em Habilidades E Poderes (Poderes
        // ganharam a mesma Maestria de Habilidades — pedido do usuário, paridade entre as 3
        // categorias); Formas não entram aqui (a Maestria delas afeta a Fadiga DINÂMICA contínua
        // enquanto a transformação está ativa, ver core/fadiga.js > getFatorFormasAtivas, não este
        // ganho instantâneo por disparo).
        const categoriaId = idCategoriaPoder(poder.categoria);
        const usaMaestriaDeDisparo = !!categoriaId && usaMaestriaRequerida(categoriaId);
        const ganhoFadigaMaestria = (usaMaestriaDeDisparo && (parseFloat(poder.maestriaRequerida) || 0) > 0)
            ? calcularGanhoFadigaMaestriaInsuficiente(poder.maestria, poder.maestriaRequerida)
            : 0;

        if (custoFinalPerc > 0 || overchargeGeraFadiga || ganhoFadigaMaestria > 0) {
            updateFicha(ficha => {
                if (custoFinalPerc > 0) {
                    const gastosZenkai = [];
                    ['mana', 'aura', 'chakra'].forEach(v => {
                        let maxDisplay = getVitalMxDisplay(v, ficha);
                        let drain = Math.floor(maxDisplay * (custoFinalPerc / 100) * fatorCustoDosEstados(ficha, v));
                        let curr = ficha[v]?.atual !== undefined ? ficha[v].atual : maxDisplay;
                        if (!ficha[v]) ficha[v] = {};
                        ficha[v].atual = Math.max(0, curr - drain);
                        gastosZenkai.push({ key: v, valor: curr - ficha[v].atual });
                    });
                    registrarGastoDeEnergia(ficha, { drenos: gastosZenkai }); // 💥 Zenkai
                }
                if (overchargeGeraFadiga || ganhoFadigaMaestria > 0) {
                    if (!ficha.combate) ficha.combate = {};
                    let ganhoTotal = 0;
                    if (overchargeGeraFadiga) ganhoTotal += calcularGanhoFadigaOvercharge(ficha, poder.elemento);
                    ganhoTotal += ganhoFadigaMaestria;
                    ficha.combate.fadigaExtra = Math.max(0, (Number(ficha.combate.fadigaExtra) || 0) + ganhoTotal);
                }
            });
            salvarFichaSilencioso();
        }

        let msg = `[ ${poder.nome.toUpperCase()} ] disparado!\n\n`;
        msg += `🎲 Dano Base dos Dados: ${poder.dadosQtd}d${poder.dadosFaces}\n`;
        msg += `➕ Dano Bruto da Ficha: +${danoBruto}\n`;

        if (isHabilidadeElemental) {
            msg += `🌪️ Ressonância do Elemento (${poder.elemento}): +${energiaElemental}\n`;
            if (poder.elementosAfetados) msg += `🌊 Afeta/Consome: ${poder.elementosAfetados}\n`;
            if (overchargeAtivo) {
                msg += `\n🔥 OVERCHARGE ATIVADO!\n`;
                // Sem Multiplicador Potencial: os Multiplicadores de Dano agora só valem no Poder Calculado.
                let danoTotalFlat = Math.floor(danoBruto + energiaElemental);
                msg += `💥 Dano Flat Estimado (Sem os dados): ${danoTotalFlat}\n`;
                msg += `🔻 Custo Aplicado: ${custoFinalPerc.toFixed(1)}% drenado da Mana, Aura e Chakra (x${multOvercharge.toFixed(2)}, pelo seu Domínio de ${poder.elemento || '?'}).\n`;
            } else {
                let danoTotalFlat = danoBruto + energiaElemental;
                msg += `💥 Dano Flat Estimado (Sem os dados): ${danoTotalFlat}\n`;
                msg += `💸 Custo: ZERO (Ressonância da Natureza).\n`;
            }
        } else {
            let danoTotalFlat = danoBruto;
            msg += `💥 Dano Flat Estimado (Sem os dados): ${danoTotalFlat}\n`;
            msg += `🔻 Custo Aplicado: ${custoFinalPerc}% drenado das Energias.\n`;
        }

        alert(msg);
        setPoderPreparandoId(null);
        setOverchargeAtivo(false);
    }, [overchargeAtivo, updateFicha, danoBruto, energiaElemental, minhaFicha, salvarFichaSilencioso]);

    // 1) Lê a resposta da IA e devolve a PRÉVIA ({ ok, itens } com avisos e o que não foi aplicado); nada é gravado.
    const lerImportacao = useCallback((jsonString, chaveInicial = 1) => {
        const lido = lerRespostaDaIA(jsonString);
        if (!lido.ok) return lido;
        return { ok: true, itens: prepararImportacao(lido.itens, abaAtual, chaveInicial, minhaFicha) };
    }, [abaAtual, minhaFicha]);

    const importacaoEmCursoRef = useRef(null);
    // 2) Grava na ficha só os itens da prévia que o jogador deixou marcados. Devolve quantos entraram.
    const confirmarImportacao = useCallback((itensPrevia) => {
        const lista = (Array.isArray(itensPrevia) ? itensPrevia : []).filter(it => it && it.marcado && it.valido && it.objeto && String(it.objeto.nome || '').trim());
        if (lista.length === 0) return 0;
        // 🧬 Habilidade de Raça (core/racas.js): jogador sem acesso é bloqueado (a IA não define quem tem acesso); o Mestre confirma a exceção.
        const acesso = separarItensPorAcessoRaca(lista, { cenario: cenarioMesaRef.current, ficha: fichaRef.current, isMestre });
        const entram = acesso.liberados.map(x => ({ it: x.item, excecao: false }));
        acesso.bloqueados.forEach(b => lerStoreRascunho()?.adicionarAviso?.(`"${b.item.objeto.nome}" não foi importada. ${b.mensagem}`, 'alerta'));
        const gravar = () => {
            if (entram.length === 0) return 0;
            const time = Date.now();
            updateFicha(f => {
                if (!f.poderes) f.poderes = [];
                entram.forEach((e, i) => { f.poderes.push(montarPoderFinal(e.it.objeto, time + i, { racaExcecao: e.excecao, racasAcesso: isMestre ? racasAcessoPadraoParaFicha(cenarioMesaRef.current, fichaRef.current) : [] })); });
            });
            salvarFirebaseImediato().catch(() => {});
            return entram.length;
        };
        // Sem Habilidade de Raça a confirmar: grava na hora e devolve o total (síncrono). Com exceções a confirmar (só o Mestre): devolve uma Promise do total.
        // Enquanto essa Promise não termina, outra chamada recebe a MESMA Promise (nada é perguntado nem gravado duas vezes).
        if (acesso.paraConfirmar.length === 0) return gravar();
        const emCurso = importacaoEmCursoRef.current;
        if (emCurso) return emCurso;
        const promessa = (async () => {
            try {
                for (const c of acesso.paraConfirmar) {
                    if (await confirmarExcecaoRaca({ mensagem: `"${c.item.objeto.nome}": ${c.mensagem}`, nomePoder: c.item.objeto.nome })) entram.push({ it: c.item, excecao: true });
                }
                return gravar();
            } finally { importacaoEmCursoRef.current = null; }
        })();
        importacaoEmCursoRef.current = promessa;
        return promessa;
    }, [updateFicha, salvarFirebaseImediato, isMestre]);

    // Atalho de uma etapa só (sem prévia): lê e grava tudo o que for válido.
    // Devolve boolean (síncrono) ou, quando o Mestre precisa confirmar exceções de Raça, uma Promise<boolean> com o resultado real.
    const injetarJsonDaIA = useCallback((jsonString) => {
        const lido = lerImportacao(jsonString);
        if (!lido.ok) {
            alert(lido.erro);
            return false;
        }
        const concluir = (total) => { alert(`Sincronização Concluída!\n\n🗡️ Inscritos: ${total}.`); return total > 0; };
        const r = confirmarImportacao(lido.itens);
        if (r && typeof r.then === 'function') return r.then(concluir);
        return concluir(r);
    }, [lerImportacao, confirmarImportacao]);

    const value = useMemo(() => ({
        minhaFicha, meuNome, isMestre, abaAtual, setAbaAtual, trocarAba, secoesAbertas, setSecoesAbertas, rascunhoAtual, cancelarEdicaoComConfirmacao,
        nomePoder, setNomePoder, descricaoPoder, setDescricaoPoder,
        poderVertente, setPoderVertente, poderElemento, setPoderElemento,
        elementosAfetados, setElementosAfetados, 
        imagemUrl, setImagemUrl, dadosQtd, setDadosQtd, dadosFaces, setDadosFaces,
        dadosExtraPoder, setDadosExtraPoder, statusFatoresPoder, setStatusFatoresPoder, formulaDanoTexto, setFormulaDanoTexto, formulaDanoAviso, aplicarFormulaDano,
        custoPercentual, setCustoPercentual, custoPercentualMax, setCustoPercentualMax, semComoPoder, setSemComoPoder, danoVerdadeiroPoder, setDanoVerdadeiroPoder, semDefesaPoder, setSemDefesaPoder, tipoAcao, setTipoAcao, usoPoder, setUsoPoder, gatilhosPoder, setGatilhosPoder, gatilhosDescartados, contadoresPoder, contadoresParaGatilhos, contadoresAvulsosDaFicha, limiteContadoresCheio, ctxProgressao, adicionarProgressaoRascunho, podeEditarContadores, adicionarContadorPoder, atualizarContadorPoder, vincularContadorPoder, removerContadorPoder, mudarContadorDoPoder, alternarGatilhoMestre, alternarArmadoGatilho, forcarGatilhoMestre, usosMaxPoder, setUsosMaxPoder, usosPorPoder, setUsosPorPoder, custoTurnoPoder, setCustoTurnoPoder, custoTurnoExtrasPoder, setCustoTurnoExtrasPoder, cobrarAoAtivarPoder, setCobrarAoAtivarPoder, recargaTurnosPoder, setRecargaTurnosPoder, reutilizacaoPoder, setReutilizacaoPoder, escudoPoder, setEscudoPoder, cenaAtivaId, poderAlcance, setPoderAlcance, poderEmpurrao, setPoderEmpurrao, poderArremesso, setPoderArremesso, origemPoder, setOrigemPoder, requisitosPoder, setRequisitosPoder, liberarRequisitosPoder,
        poderArea, setPoderArea, armaVinculada, setArmaVinculada,
        maestriaPoder, setMaestriaPoder, fadigaPorUsoPoder, setFadigaPorUsoPoder,
        maestriaRequeridaPoder, setMaestriaRequeridaPoder,
        pastaPoder, setPastaPoder, pastasExistentes, renomearPastaForma, pastasAbertas, alternarPasta, definirPastasAbertas,
        estagiosEditor, setEstagiosEditor, mudarEstagioPoder,
        nomeEfeito, setNomeEfeito, novoAtr, setNovoAtr, novoProp, setNovoProp, novoVal, setNovoVal,
        novoQuando, setNovoQuando, novoEscopo, setNovoEscopo, novoQuandoPassivo, setNovoQuandoPassivo, novoEscopoPassivo, setNovoEscopoPassivo,
        novoEscala, setNovoEscala, novoEscalaPassivo, setNovoEscalaPassivo,
        nomeEfeitoPassivo, setNomeEfeitoPassivo, novoAtrPassivo, setNovoAtrPassivo,
        novoPropPassivo, setNovoPropPassivo, novoValPassivo, setNovoValPassivo,
        uploadingImg, setUploadingImg, vincularAberto, setVincularAberto,
        poderPreparandoId, setPoderPreparandoId, overchargeAtivo, setOverchargeAtivo,
        formRef, vincularRef,
        addEfeitoTemp, removerEfeitoTemp, editarEfeitoTemp, addEfeitoPassivoTemp, removerEfeitoPassivoTemp, editarEfeitoPassivoTemp,
        handleImageUpload, salvarNovoPoder, definirRacasAcessoDoPoder, editarPoder, cancelarEdicaoPoder,
        togglePoder, deletarPoder, moverPoder, vincularArmaAoPoder, salvarFormaPoder,
        deletarFormaPoder, ativarFormaPoder,
        armasEquipadas, itensFiltrados, relatorioAuditoria,
        curMana, curAura, curChakra, energiaElemental, danoBruto,
        dispararAtaque, efeitosTemp, efeitosTempPassivos, poderEditandoId,
        injetarJsonDaIA, lerImportacao, confirmarImportacao
    }), [
        minhaFicha, meuNome, isMestre, abaAtual, trocarAba, secoesAbertas, rascunhoAtual, cancelarEdicaoComConfirmacao,
        nomePoder, descricaoPoder, poderVertente, poderElemento, elementosAfetados,
        imagemUrl, dadosQtd, dadosFaces, dadosExtraPoder, statusFatoresPoder, formulaDanoTexto, formulaDanoAviso, aplicarFormulaDano, custoPercentual, custoPercentualMax, semComoPoder, danoVerdadeiroPoder, semDefesaPoder, tipoAcao, usoPoder, gatilhosPoder, contadoresPoder, contadoresParaGatilhos, contadoresAvulsosDaFicha, limiteContadoresCheio, ctxProgressao, adicionarProgressaoRascunho, podeEditarContadores, adicionarContadorPoder, atualizarContadorPoder, vincularContadorPoder, removerContadorPoder, mudarContadorDoPoder, alternarGatilhoMestre, alternarArmadoGatilho, forcarGatilhoMestre, usosMaxPoder, usosPorPoder, custoTurnoPoder, custoTurnoExtrasPoder, recargaTurnosPoder, reutilizacaoPoder, escudoPoder, cenaAtivaId, poderEmpurrao, poderArremesso, origemPoder, requisitosPoder, liberarRequisitosPoder, poderAlcance,
        poderArea, armaVinculada, maestriaPoder, maestriaMexida, fadigaPorUsoPoder, maestriaRequeridaPoder, pastaPoder, pastasExistentes, renomearPastaForma, pastasAbertas, alternarPasta, definirPastasAbertas,
        estagiosEditor, setEstagiosEditor, mudarEstagioPoder,
        nomeEfeito, novoAtr, novoProp, novoVal, novoQuando, novoEscopo, novoQuandoPassivo, novoEscopoPassivo,
        nomeEfeitoPassivo, novoAtrPassivo, novoPropPassivo, novoValPassivo,
        uploadingImg, vincularAberto, poderPreparandoId, overchargeAtivo,
        addEfeitoTemp, removerEfeitoTemp, editarEfeitoTemp, addEfeitoPassivoTemp, removerEfeitoPassivoTemp, editarEfeitoPassivoTemp,
        handleImageUpload, salvarNovoPoder, definirRacasAcessoDoPoder, editarPoder, cancelarEdicaoPoder,
        togglePoder, deletarPoder, moverPoder, vincularArmaAoPoder, salvarFormaPoder,
        deletarFormaPoder, ativarFormaPoder,
        armasEquipadas, itensFiltrados, relatorioAuditoria,
        curMana, curAura, curChakra, energiaElemental, danoBruto,
        dispararAtaque, efeitosTemp, efeitosTempPassivos, poderEditandoId, injetarJsonDaIA, lerImportacao, confirmarImportacao
    ]);

    return (
        <PoderesFormContext.Provider value={value}>
            {children}
        </PoderesFormContext.Provider>
    );
}