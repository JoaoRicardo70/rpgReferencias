import React, { createContext, useContext, useState, useRef, useCallback, useMemo, useEffect } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from '../../core/vitals';
import { equiparCobraReacao } from '../../core/acaoPoder';
import useGastarAcao from '../../hooks/useGastarAcao';
import { normalizarValorDanoDados } from '../../core/danoDados';
import { dispararEventoNaFicha } from '../../core/gatilhosAplicar';
import { enviarParaFeed } from '../../services/firebase-sync';
import { desligarOQuePerdeuRequisito } from '../../core/custoPorTurno';
import { motivoContratoImpede } from '../../core/contratoArma';
import { campoEscopoDaReducao } from '../../core/alvoDano';
import { itemQuebrado } from '../../core/durabilidade';
import { aplicarSemDefesa, lerSemDefesa } from '../../core/semDefesa';
import { TIPOS_ARMA } from '../../core/requisitosHabilidade';
import { comPontoDecimal, trocarEfeito } from '../../core/editarEfeito';

// Tipos de arma: lista única em core/requisitosHabilidade.js (TIPOS_ARMA), mais os criados pelo Mestre.
export const ARMA_TIPOS = TIPOS_ARMA.map(t => t.id);
export const RARIDADES = ['comum', 'rara', 'avançada', 'lendaria', 'lendaria (Longuinus)', 'espiritual', 'fantasma nobre'];

export const BONUS_OPTIONS = [
    { value: 'mult_dano', label: 'Mult Poder (ex-Mult Dano)' },
    { value: 'dano_bruto', label: 'Dano Bruto' },
    { value: 'letalidade', label: 'Letalidade' },
    { value: 'bonus_acerto', label: 'Bonus Acerto' },
    { value: 'bonus_evasiva', label: 'Bonus Evasiva' },
    { value: 'bonus_resistencia', label: 'Bonus Resistencia' },
    { value: 'mult_escudo', label: 'Mult Escudo' },
];

const ArsenalFormContext = createContext(null);

export function useArsenalForm() {
    const ctx = useContext(ArsenalFormContext);
    if (!ctx) return null;
    return ctx;
}

export function ArsenalFormProvider({ children }) {
    // Ficha ativa: a minha, ou a da entidade que o Mestre está vendo (Ficha Definitiva / Mapa), pelo mesmo mecanismo do Grimório.
    const { ficha: minhaFicha, updateFicha, nome: nomeAlvo } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const cenaAtivaId = useStore(s => s.cenario?.ativa) || 'default';
    const itemEditandoId = useStore(s => s.itemEditandoId);
    const setItemEditandoId = useStore(s => s.setItemEditandoId);
    const efeitosTempArsenal = useStore(s => s.efeitosTempArsenal);
    const setEfeitosTempArsenal = useStore(s => s.setEfeitosTempArsenal);
    const efeitosTempPassivosArsenal = useStore(s => s.efeitosTempPassivosArsenal);
    const setEfeitosTempPassivosArsenal = useStore(s => s.setEfeitosTempPassivosArsenal);

    const [nomeItem, setNomeItem] = useState('');
    const [tipoItem, setTipoItem] = useState('arma');
    const [bonusTipo, setBonusTipo] = useState('mult_dano');
    const [bonusValor, setBonusValor] = useState('');
    const [armaDadosQtd, setArmaDadosQtd] = useState(1);
    const [armaDadosFaces, setArmaDadosFaces] = useState(20);
    const [armaAlcance, setArmaAlcance] = useState(1);
    const [armaTipo, setArmaTipo] = useState('espada');
    const [raridade, setRaridade] = useState('comum');
    const [semDefesaItem, setSemDefesaItem] = useState({}); // 🎯 Indesviável/Imbloqueável da arma (core/semDefesa.js)

    const [nomeEfeito, setNomeEfeito] = useState('');
    const [novoAtr, setNovoAtr] = useState('forca');
    const [novoProp, setNovoProp] = useState('base');
    const [novoVal, setNovoVal] = useState('');
    const [nomeEfeitoPassivo, setNomeEfeitoPassivo] = useState('');
    const [novoAtrPassivo, setNovoAtrPassivo] = useState('forca');
    const [novoPropPassivo, setNovoPropPassivo] = useState('base');
    const [novoValPassivo, setNovoValPassivo] = useState('');
    // 🛡️ Contra qual dano uma redução vale (core/alvoDano.js); vazio = todo dano.
    const [novoEscopo, setNovoEscopo] = useState('');
    const [novoEscopoPassivo, setNovoEscopoPassivo] = useState('');

    const formRef = useRef(null);

    const addEfeitoTemp = useCallback(() => {
        if (!novoVal || !nomeEfeito.trim()) { alert('Preencha o nome e o valor do efeito!'); return; }
        const dado = novoAtr === 'dano_dados' ? normalizarValorDanoDados(novoVal) : null;
        if (novoAtr === 'dano_dados' && !dado) { alert('Dado de dano inválido: escreva no formato NdM, por exemplo 20d6.'); return; }
        setEfeitosTempArsenal([...efeitosTempArsenal, { nome: nomeEfeito.trim(), atributo: novoAtr, propriedade: dado ? 'base' : novoProp, valor: dado || comPontoDecimal(novoVal), ...campoEscopoDaReducao(novoAtr, novoEscopo) }]);
        setNovoVal('');
        setNomeEfeito('');
        setNovoEscopo('');
    }, [novoVal, nomeEfeito, efeitosTempArsenal, novoAtr, novoProp, novoEscopo, setEfeitosTempArsenal]);

    const removerEfeitoTemp = useCallback((index) => {
        setEfeitosTempArsenal(efeitosTempArsenal.filter((_, i) => i !== index));
    }, [efeitosTempArsenal, setEfeitosTempArsenal]);

    // ✏️ Muda só o valor de um efeito já na lista (core/editarEfeito.js).
    const editarEfeitoTemp = useCallback((index, efeito) => setEfeitosTempArsenal(trocarEfeito(efeitosTempArsenal, index, efeito)), [efeitosTempArsenal, setEfeitosTempArsenal]);
    const editarEfeitoPassivoTemp = useCallback((index, efeito) => setEfeitosTempPassivosArsenal(trocarEfeito(efeitosTempPassivosArsenal, index, efeito)), [efeitosTempPassivosArsenal, setEfeitosTempPassivosArsenal]);

    const addEfeitoPassivoTemp = useCallback(() => {
        if (!novoValPassivo || !nomeEfeitoPassivo.trim()) { alert('Preencha o nome e o valor do efeito passivo!'); return; }
        const dado = novoAtrPassivo === 'dano_dados' ? normalizarValorDanoDados(novoValPassivo) : null;
        if (novoAtrPassivo === 'dano_dados' && !dado) { alert('Dado de dano inválido: escreva no formato NdM, por exemplo 20d6.'); return; }
        setEfeitosTempPassivosArsenal([...efeitosTempPassivosArsenal, { nome: nomeEfeitoPassivo.trim(), atributo: novoAtrPassivo, propriedade: dado ? 'base' : novoPropPassivo, valor: dado || comPontoDecimal(novoValPassivo), ...campoEscopoDaReducao(novoAtrPassivo, novoEscopoPassivo) }]);
        setNovoValPassivo('');
        setNomeEfeitoPassivo('');
        setNovoEscopoPassivo('');
    }, [novoValPassivo, nomeEfeitoPassivo, efeitosTempPassivosArsenal, novoAtrPassivo, novoPropPassivo, novoEscopoPassivo, setEfeitosTempPassivosArsenal]);

    const removerEfeitoPassivoTemp = useCallback((index) => {
        setEfeitosTempPassivosArsenal(efeitosTempPassivosArsenal.filter((_, i) => i !== index));
    }, [efeitosTempPassivosArsenal, setEfeitosTempPassivosArsenal]);

    const cancelarEdicaoItem = useCallback(() => {
        setItemEditandoId(null);
        setNomeItem('');
        setTipoItem('arma');
        setBonusTipo('mult_dano');
        setBonusValor('');
        setArmaDadosQtd(1);
        setArmaDadosFaces(20);
        setArmaAlcance(1);
        setArmaTipo('espada');
        setRaridade('comum');
        setSemDefesaItem({});
        setEfeitosTempArsenal([]);
        setEfeitosTempPassivosArsenal([]);
    }, [setItemEditandoId, setEfeitosTempArsenal, setEfeitosTempPassivosArsenal]);

    // O item em edição e os efeitos temporários vivem no store (globais): ao fechar o painel ou trocar de ficha em foco
    // eles não podem "grudar" e cair numa forja de outro personagem.
    useEffect(() => () => { cancelarEdicaoItem(); }, [nomeAlvo, cancelarEdicaoItem]);

    const gastarAcao = useGastarAcao();
    const toggleEquiparItem = useCallback((id) => {
        // Equipar item que eleva o Poder Calculado e foi marcado como Reação gasta uma Reação (core/acaoPoder.js).
        const alvoItem = (minhaFicha?.inventario || []).find(i => i.id === id);
        if (alvoItem && !alvoItem.equipado && itemQuebrado(alvoItem)) { alert(`${alvoItem.nome || 'Este item'} está quebrado. Conserte-o antes de equipar.`); return; }
        const contrato = alvoItem && !alvoItem.equipado ? motivoContratoImpede(minhaFicha, alvoItem) : '';
        if (contrato) { alert(contrato); return; }
        if (alvoItem && !alvoItem.equipado && equiparCobraReacao(alvoItem) && !gastarAcao({ tipoAcao: 'reacao' })) return;
        const textosGatilhos = [];
        updateFicha((ficha) => {
            if (!ficha.inventario) return;
            const itemIndex = ficha.inventario.findIndex(i => i.id === id);
            if (itemIndex === -1) return;

            const oldM = capturarMaximosAtuais(ficha);

            const itemToEquip = ficha.inventario[itemIndex];
            if (!itemToEquip.equipado && motivoContratoImpede(ficha, itemToEquip)) return;
            if (!itemToEquip.equipado && (itemToEquip.tipo === 'arma' || itemToEquip.tipo === 'armadura')) {
                ficha.inventario.forEach(i => {
                    if (i.tipo === itemToEquip.tipo && i.equipado) i.equipado = false;
                });
            }
            ficha.inventario[itemIndex].equipado = !ficha.inventario[itemIndex].equipado;
            // 🌳 Trocar/desequipar arma: o que exigia a arma (ou estar desarmado) desliga.
            desligarOQuePerdeuRequisito(ficha);

            if (!ficha.inventario[itemIndex].equipado) {
                ficha.inventario[itemIndex].formaAtivaId = null;
                ficha.inventario[itemIndex].configAtivaId = null;
            }

            rescalarVitaisProporcional(ficha, oldM);
            // 🔔 Gatilho armaTrocada (core/gatilhos.js): só ao EQUIPAR uma arma (não ao desequipar); alimenta contadores/efeitos por arma.
            const equipado = ficha.inventario[itemIndex];
            if (equipado.equipado && equipado.tipo === 'arma') {
                try { dispararEventoNaFicha(ficha, { tipo: 'armaTrocada', armaTipo: String(equipado.armaTipo || '') }, { cenaId: cenaAtivaId, nome: nomeAlvo }).textos.forEach(t => textosGatilhos.push(t)); } catch (e) { console.error('Gatilho de arma falhou', e); }
            }
        });
        callSave();
        if (textosGatilhos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${textosGatilhos.join(' · ')}` });
    }, [updateFicha, callSave, minhaFicha, gastarAcao, cenaAtivaId, nomeAlvo]);

    const salvarNovoItem = useCallback(() => {
        const n = nomeItem.trim();
        if (!n) { alert('Falta o nome do Equipamento!'); return; }

        updateFicha((ficha) => {
            if (!ficha.inventario) ficha.inventario = [];

            if (itemEditandoId) {
                const ix = ficha.inventario.findIndex(i => i.id === itemEditandoId);
                if (ix !== -1) {
                    ficha.inventario[ix].nome = n;
                    ficha.inventario[ix].tipo = tipoItem;
                    ficha.inventario[ix].elemento = 'Neutro';
                    ficha.inventario[ix].bonusTipo = bonusTipo;
                    ficha.inventario[ix].bonusValor = bonusValor;
                    ficha.inventario[ix].armaTipo = tipoItem === 'arma' ? armaTipo : '';
                    ficha.inventario[ix].raridade = raridade;
                    aplicarSemDefesa(ficha.inventario[ix], tipoItem === 'arma' ? semDefesaItem : {});
                    if (tipoItem === 'arma') {
                        ficha.inventario[ix].dadosQtd = parseInt(armaDadosQtd) || 1;
                        ficha.inventario[ix].dadosFaces = parseInt(armaDadosFaces) || 20;
                        ficha.inventario[ix].alcance = parseFloat(armaAlcance) || 1;
                    }
                    // Qualquer tipo de item pode ter efeitos ativos e passivos
                    ficha.inventario[ix].efeitos = JSON.parse(JSON.stringify(efeitosTempArsenal));
                    ficha.inventario[ix].efeitosPassivos = JSON.parse(JSON.stringify(efeitosTempPassivosArsenal));
                }
            } else {
                ficha.inventario.push({
                    id: Date.now(),
                    nome: n,
                    tipo: tipoItem,
                    elemento: 'Neutro',
                    bonusTipo: bonusTipo,
                    bonusValor: bonusValor,
                    armaTipo: tipoItem === 'arma' ? armaTipo : '',
                    raridade: raridade,
                    ...(tipoItem === 'arma' ? lerSemDefesa(semDefesaItem) : {}),
                    dadosQtd: tipoItem === 'arma' ? (parseInt(armaDadosQtd) || 1) : 0,
                    dadosFaces: tipoItem === 'arma' ? (parseInt(armaDadosFaces) || 20) : 0,
                    alcance: tipoItem === 'arma' ? (parseFloat(armaAlcance) || 1) : 0,
                    efeitos: JSON.parse(JSON.stringify(efeitosTempArsenal)),
                    efeitosPassivos: JSON.parse(JSON.stringify(efeitosTempPassivosArsenal)),
                    equipado: false
                });
            }
        });

        cancelarEdicaoItem();
        setNomeItem('');
        setBonusValor('');
        callSave();
    }, [nomeItem, itemEditandoId, tipoItem, bonusTipo, bonusValor, armaTipo, raridade, semDefesaItem, armaDadosQtd, armaDadosFaces, armaAlcance, efeitosTempArsenal, efeitosTempPassivosArsenal, updateFicha, callSave, cancelarEdicaoItem]);

    const editarItem = useCallback((id) => {
        const p = (minhaFicha?.inventario || []).find(i => i.id === id);
        if (!p) return;
        if (p.equipado) {
            toggleEquiparItem(id);
            alert(`O item [${p.nome}] foi DESEQUIPADO para edicao.`);
        }

        setItemEditandoId(p.id);
        setNomeItem(p.nome);
        setTipoItem(p.tipo);
        setBonusTipo(p.bonusTipo);
        setBonusValor(p.bonusValor);
        setArmaDadosQtd(p.dadosQtd || 1);
        setArmaDadosFaces(p.dadosFaces || 20);
        setArmaAlcance(p.alcance || 1);
        setArmaTipo(p.armaTipo || 'espada');
        setRaridade(p.raridade || 'comum');
        setSemDefesaItem(lerSemDefesa(p));
        setEfeitosTempArsenal(JSON.parse(JSON.stringify(p.efeitos || [])));
        setEfeitosTempPassivosArsenal(JSON.parse(JSON.stringify(p.efeitosPassivos || [])));
        if (formRef.current) formRef.current.scrollIntoView({ behavior: 'smooth' });
    }, [minhaFicha, toggleEquiparItem, setItemEditandoId, setEfeitosTempArsenal, setEfeitosTempPassivosArsenal]);

    const deletarItem = useCallback((id) => {
        if (!window.confirm('Deseja destruir este equipamento permanentemente?')) return;
        updateFicha((ficha) => {
            const oldM = capturarMaximosAtuais(ficha);
            ficha.inventario = (ficha.inventario || []).filter(i => i.id !== id);
            desligarOQuePerdeuRequisito(ficha, { semBloqueio: true });
            rescalarVitaisProporcional(ficha, oldM);
        });
        callSave();
    }, [updateFicha, callSave]);

    const salvarFormaItem = useCallback((itemId, forma) => {
        updateFicha((ficha) => {
            const item = (ficha.inventario || []).find(i => i.id === itemId);
            if (!item) return;
            if (!item.formas) item.formas = [];
            const ix = item.formas.findIndex(f => f.id === forma.id);
            if (ix !== -1) {
                item.formas[ix] = forma;
            } else {
                item.formas.push(forma);
            }
        });
        callSave();
    }, [updateFicha, callSave]);

    const deletarFormaItem = useCallback((itemId, formaId) => {
        updateFicha((ficha) => {
            const item = (ficha.inventario || []).find(i => i.id === itemId);
            if (!item) return;
            const oldM = capturarMaximosAtuais(ficha);
            item.formas = (item.formas || []).filter(f => f.id !== formaId);
            if (item.formaAtivaId === formaId) {
                item.formaAtivaId = null;
                item.configAtivaId = null;
            }
            rescalarVitaisProporcional(ficha, oldM);
        });
        callSave();
    }, [updateFicha, callSave]);

    const ativarFormaItem = useCallback((itemId, formaId, configId = null) => {
        updateFicha((ficha) => {
            const item = (ficha.inventario || []).find(i => i.id === itemId);
            if (!item) return;
            const oldM = capturarMaximosAtuais(ficha);

            item.formaAtivaId = formaId;
            item.configAtivaId = configId;

            rescalarVitaisProporcional(ficha, oldM);
        });
        callSave();
    }, [updateFicha, callSave]);

    // Qtd, Kg e Descrição do item direto na lista (campos de texto: grava no estado e salva com debounce).
    const atualizarCampoItem = useCallback((id, campo, valor) => {
        updateFicha((ficha) => {
            const item = (ficha.inventario || []).find(i => i.id === id);
            if (item) item[campo] = valor;
        });
        callSave();
    }, [updateFicha, callSave]);

    const inventario = minhaFicha?.inventario || [];

    const value = useMemo(() => ({
        nomeItem, setNomeItem,
        tipoItem, setTipoItem,
        bonusTipo, setBonusTipo,
        bonusValor, setBonusValor,
        armaDadosQtd, setArmaDadosQtd,
        armaDadosFaces, setArmaDadosFaces,
        armaAlcance, setArmaAlcance,
        armaTipo, setArmaTipo,
        raridade, setRaridade,
        semDefesaItem, setSemDefesaItem,
        nomeEfeito, setNomeEfeito,
        novoAtr, setNovoAtr,
        novoProp, setNovoProp,
        novoVal, setNovoVal, novoEscopo, setNovoEscopo, novoEscopoPassivo, setNovoEscopoPassivo,
        nomeEfeitoPassivo, setNomeEfeitoPassivo,
        novoAtrPassivo, setNovoAtrPassivo,
        novoPropPassivo, setNovoPropPassivo,
        novoValPassivo, setNovoValPassivo,
        formRef,
        itemEditandoId,
        efeitosTempArsenal,
        efeitosTempPassivosArsenal,
        inventario,
        addEfeitoTemp,
        removerEfeitoTemp,
        addEfeitoPassivoTemp,
        removerEfeitoPassivoTemp,
        editarEfeitoTemp,
        editarEfeitoPassivoTemp,
        salvarNovoItem,
        editarItem,
        cancelarEdicaoItem,
        toggleEquiparItem,
        deletarItem,
        salvarFormaItem,
        deletarFormaItem,
        ativarFormaItem,
        atualizarCampoItem,
    }), [
        nomeItem, tipoItem, bonusTipo, bonusValor,
        armaDadosQtd, armaDadosFaces, armaAlcance, armaTipo, raridade, semDefesaItem,
        nomeEfeito, novoAtr, novoProp, novoVal, novoEscopo, novoEscopoPassivo,
        nomeEfeitoPassivo, novoAtrPassivo, novoPropPassivo, novoValPassivo,
        itemEditandoId, efeitosTempArsenal, efeitosTempPassivosArsenal, inventario,
        addEfeitoTemp, removerEfeitoTemp, addEfeitoPassivoTemp, removerEfeitoPassivoTemp, editarEfeitoTemp, editarEfeitoPassivoTemp,
        salvarNovoItem, editarItem, cancelarEdicaoItem, toggleEquiparItem,
        deletarItem, salvarFormaItem, deletarFormaItem, ativarFormaItem, atualizarCampoItem,
    ]);

    return (
        <ArsenalFormContext.Provider value={value}>
            {children}
        </ArsenalFormContext.Provider>
    );
}
