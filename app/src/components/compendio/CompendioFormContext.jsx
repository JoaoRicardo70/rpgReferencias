import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { MECANICA_CLASSE, MECANICA_CLASSE_CANDIDATO, MECANICA_CLASSE_GRAND } from '../../core/classesMecanicas.js';
import useStore from '../../stores/useStore';
import { normalizarMecanica } from '../../core/estadosDaMesa';
import { salvarFichaSilencioso, enviarParaFeed } from '../../services/firebase-sync';
import { iconeUrlPadraoDaClasse } from '../../core/classIcons';
import { CLASSES_REGULARES_BASE, CLASSES_EXTRA_BASE, CONDICOES_BASE, ELEMENTOS_BASE, REGRAS_BASE } from '../../core/compendioBase.js';
import { pedidoDeSecaoValido } from '../../core/telaSexta';

// Dados base (Classes, Condições, Elementos, Regras): core/compendioBase.js.
const CompendioFormContext = createContext(null);

export function useCompendioForm() {
    const ctx = useContext(CompendioFormContext);
    if (!ctx) return null;
    return ctx;
}

export function CompendioFormProvider({ children }) {
    const minhaFicha = useStore(s => s.minhaFicha);
    const personagens = useStore(s => s.personagens);
    const isMestre = useStore(s => s.isMestre);
    const updateFicha = useStore(s => s.updateFicha);

    // 🖥️ A Sexta-Feira pode pedir uma seção (abrir_na_tela "supremo" ou "lore" + seção): vale só se o pedido for recente.
    const secaoPedida = useStore(s => s.compendioSecaoPedida);
    const [secaoAtiva, setSecaoAtiva] = useState(() => (pedidoDeSecaoValido(useStore.getState().compendioSecaoPedida) ? useStore.getState().compendioSecaoPedida.secao : 'classes'));
    useEffect(() => { if (pedidoDeSecaoValido(secaoPedida)) setSecaoAtiva(secaoPedida.secao); }, [secaoPedida]);
    const [editandoId, setEditandoId] = useState(null);
    const [mesaGrand, setMesaGrand] = useState('presente');

    const [tempNome, setTempNome] = useState('');
    const [tempTitulo, setTempTitulo] = useState('');
    const [tempPassiva, setTempPassiva] = useState('');
    const [tempDesc, setTempDesc] = useState('');
    const [tempEfeito, setTempEfeito] = useState('');
    const [tempIconeUrl, setTempIconeUrl] = useState('');
    const [tempEfeitosMat, setTempEfeitosMat] = useState([]);
    const [tempHabilidadeGrand, setTempHabilidadeGrand] = useState('');

    const [editandoItemTipo, setEditandoItemTipo] = useState(null);
    const [tempItem, setTempItem] = useState({});

    // 🔥 NOVO MOTOR DE LEITURA DO COMPÊNDIO (AGORA VARRE TODA A MESA) 🔥
    const overridesCompendio = useMemo(() => {
        let globais = { classes: {}, grands: {}, condicoes: {}, elementos: {}, regras: {} };

        if (personagens) {
            Object.values(personagens).forEach(p => {
                if (p && p.compendioOverrides) {
                    if (p.compendioOverrides.classes) Object.assign(globais.classes, p.compendioOverrides.classes);
                    if (p.compendioOverrides.grands) Object.assign(globais.grands, p.compendioOverrides.grands);
                    if (p.compendioOverrides.condicoes) Object.assign(globais.condicoes, p.compendioOverrides.condicoes);
                    if (p.compendioOverrides.elementos) Object.assign(globais.elementos, p.compendioOverrides.elementos);
                    if (p.compendioOverrides.regras) Object.assign(globais.regras, p.compendioOverrides.regras);
                }
            });
        }

        if (minhaFicha && minhaFicha.compendioOverrides) {
            if (minhaFicha.compendioOverrides.classes) Object.assign(globais.classes, minhaFicha.compendioOverrides.classes);
            if (minhaFicha.compendioOverrides.grands) Object.assign(globais.grands, minhaFicha.compendioOverrides.grands);
            if (minhaFicha.compendioOverrides.condicoes) Object.assign(globais.condicoes, minhaFicha.compendioOverrides.condicoes);
            if (minhaFicha.compendioOverrides.elementos) Object.assign(globais.elementos, minhaFicha.compendioOverrides.elementos);
            if (minhaFicha.compendioOverrides.regras) Object.assign(globais.regras, minhaFicha.compendioOverrides.regras);
        }

        return globais;
    }, [minhaFicha, personagens]);

    const mesclarComOverrides = useCallback((baseArray, tipo) => {
        const overridesObj = overridesCompendio[tipo] || {};
        const map = {};
        baseArray.forEach(item => map[item.id] = { ...item });
        Object.keys(overridesObj).forEach(k => {
            if (overridesObj[k].deletado) {
                delete map[k];
            } else if (map[k]) {
                // Editar sem trocar o ícone grava iconeUrl vazio: aí fica o ícone que vem com o site.
                const iconeBase = map[k].iconeUrl;
                map[k] = { ...map[k], ...overridesObj[k] };
                if (iconeBase && !map[k].iconeUrl) map[k].iconeUrl = iconeBase;
            } else {
                // O editor salva o override sem id: sem isso a Classe vira um card sem id e aparece duplicada.
                map[k] = { ...overridesObj[k], id: overridesObj[k].id || k };
            }
        });
        return Object.values(map);
    }, [overridesCompendio]);

    // O texto dos efeitos das Classes com mecânica em código vem SEMPRE do código (um "efeito" salvo
    // antes como override do Compêndio ficaria desatualizado): comum, Candidato a Grand e Grand.
    const comTextosDeCodigo = useCallback((c) => {
        if (!c || !MECANICA_CLASSE[c.id]) return c;
        // Classes sem número que cresça (Alter Ego/Pretender) não repetem o mesmo texto nos 3 níveis.
        const candidato = MECANICA_CLASSE_CANDIDATO[c.id] !== MECANICA_CLASSE[c.id] ? MECANICA_CLASSE_CANDIDATO[c.id] : '';
        const grand = MECANICA_CLASSE_GRAND[c.id] !== MECANICA_CLASSE[c.id] ? MECANICA_CLASSE_GRAND[c.id] : '';
        return { ...c, efeito: MECANICA_CLASSE[c.id], efeitoCandidato: candidato, efeitoGrand: grand, mecanicaEmCodigo: true };
    }, []);

    const regulares = useMemo(() => mesclarComOverrides(CLASSES_REGULARES_BASE, 'classes').filter(c => CLASSES_REGULARES_BASE.some(b => b.id === c.id) || (!c.isExtra && !CLASSES_EXTRA_BASE.some(b => b.id === c.id))).map(comTextosDeCodigo), [mesclarComOverrides, comTextosDeCodigo]);
    const extras = useMemo(() => mesclarComOverrides(CLASSES_EXTRA_BASE, 'classes').filter(c => CLASSES_EXTRA_BASE.some(b => b.id === c.id) || (c.isExtra && !CLASSES_REGULARES_BASE.some(b => b.id === c.id))).map(comTextosDeCodigo), [mesclarComOverrides, comTextosDeCodigo]);
    const todasClasses = useMemo(() => [...regulares, ...extras], [regulares, extras]);
    
    const condicoes = useMemo(() => mesclarComOverrides(CONDICOES_BASE, 'condicoes'), [mesclarComOverrides]);
    const elementos = useMemo(() => mesclarComOverrides(ELEMENTOS_BASE, 'elementos'), [mesclarComOverrides]);
    const regras = useMemo(() => mesclarComOverrides(REGRAS_BASE, 'regras'), [mesclarComOverrides]);

    const grands = useMemo(() => overridesCompendio.grands || {}, [overridesCompendio]);

    const handleDefinirGrand = useCallback((classeId, nomeTitular) => {
        updateFicha(f => {
            if (!f.compendioOverrides) f.compendioOverrides = {};
            if (!f.compendioOverrides.grands) f.compendioOverrides.grands = {};
            f.compendioOverrides.grands[`${classeId}_${mesaGrand}`] = nomeTitular;
            if (nomeTitular) {
                const keyCand = `${classeId}_${mesaGrand}_candidatos`;
                const listaCandidatos = f.compendioOverrides.grands[keyCand] || [];
                if (listaCandidatos.includes(nomeTitular)) {
                    f.compendioOverrides.grands[keyCand] = listaCandidatos.filter(n => n !== nomeTitular);
                }
            }
        });
        salvarFichaSilencioso();
        if (nomeTitular) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🏛️ O Trono da Ascensão (${mesaGrand.toUpperCase()}) ressoou! ${nomeTitular.toUpperCase()} foi coroado(a) como GRAND ${classeId.toUpperCase()}!` });
        else enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🩸 O Trono da Ascensão (${mesaGrand.toUpperCase()}) de GRAND ${classeId.toUpperCase()} está agora VAGO!` });
    }, [updateFicha, mesaGrand]);

    const handleAdicionarCandidato = useCallback((classeId, nomeCandidato) => {
        if (!nomeCandidato) return;
        updateFicha(f => {
            if (!f.compendioOverrides) f.compendioOverrides = {};
            if (!f.compendioOverrides.grands) f.compendioOverrides.grands = {};
            const keyCand = `${classeId}_${mesaGrand}_candidatos`;
            const lista = f.compendioOverrides.grands[keyCand] || [];
            if (!lista.includes(nomeCandidato)) {
                f.compendioOverrides.grands[keyCand] = [...lista, nomeCandidato];
            }
        });
        salvarFichaSilencioso();
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🌟 O sistema reconhece o poder divino! ${nomeCandidato.toUpperCase()} é agora oficialmente um(a) CANDIDATO(A) A GRAND ${classeId.toUpperCase()} (${mesaGrand})!` });
    }, [updateFicha, mesaGrand]);

    const handleRemoverCandidato = useCallback((classeId, nomeCandidato) => {
        updateFicha(f => {
            if (!f.compendioOverrides?.grands) return;
            const keyCand = `${classeId}_${mesaGrand}_candidatos`;
            const lista = f.compendioOverrides.grands[keyCand] || [];
            f.compendioOverrides.grands[keyCand] = lista.filter(n => n !== nomeCandidato);
        });
        salvarFichaSilencioso();
    }, [updateFicha, mesaGrand]);

    const handleDefinirIconeGrand = useCallback((classeId, e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                updateFicha(f => {
                    if (!f.compendioOverrides) f.compendioOverrides = {};
                    if (!f.compendioOverrides.grands) f.compendioOverrides.grands = {};
                    f.compendioOverrides.grands[`${classeId}_${mesaGrand}_icone`] = reader.result;
                });
                salvarFichaSilencioso();
            };
            reader.readAsDataURL(file);
        }
    }, [updateFicha, mesaGrand]);

    const limparIconeGrand = useCallback((classeId) => {
        updateFicha(f => {
            if (f.compendioOverrides?.grands) {
                delete f.compendioOverrides.grands[`${classeId}_${mesaGrand}_icone`];
            }
        });
        salvarFichaSilencioso();
    }, [updateFicha, mesaGrand]);

    const iniciarEdicao = useCallback((classe) => {
        setEditandoId(classe.id); setTempNome(classe.nome || ''); setTempTitulo(classe.titulo || '');
        setTempPassiva(classe.passiva || ''); setTempDesc(classe.desc || ''); setTempEfeito(classe.efeito || '');
        setTempIconeUrl(classe.iconeUrl || ''); setTempHabilidadeGrand(classe.habilidadeGrand || ''); setTempEfeitosMat(classe.efeitosMatematicos ? classe.efeitosMatematicos.map(ef => ({ ...ef })) : []);
    }, []);

    const salvarEdicao = useCallback((id) => {
        updateFicha(f => {
            if (!f.compendioOverrides) f.compendioOverrides = {};
            if (!f.compendioOverrides.classes) f.compendioOverrides.classes = {};
            // O ícone que vem com o site não é gravado na ficha (fica vazio = usa o do site, e acompanha se ele mudar).
            const iconeProprio = tempIconeUrl && tempIconeUrl !== iconeUrlPadraoDaClasse(id) ? tempIconeUrl : '';
            f.compendioOverrides.classes[id] = { nome: tempNome, titulo: tempTitulo, passiva: tempPassiva, desc: tempDesc, efeito: tempEfeito, iconeUrl: iconeProprio, habilidadeGrand: tempHabilidadeGrand, efeitosMatematicos: tempEfeitosMat };
        });
        salvarFichaSilencioso(); setEditandoId(null);
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: '📜 O Mestre reescreveu os registos matemáticos do Compêndio!' });
    }, [updateFicha, tempNome, tempTitulo, tempPassiva, tempDesc, tempEfeito, tempIconeUrl, tempHabilidadeGrand, tempEfeitosMat]);

    const cancelarEdicao = useCallback(() => setEditandoId(null), []);

    const handleEfMat = useCallback((index, campo, valor) => {
        setTempEfeitosMat(prev => prev.map((ef, i) => {
            if (i === index) {
                if (campo === 'propriedade' && valor !== 'proficiencia_arma' && ef.propriedade === 'proficiencia_arma') {
                    return { ...ef, [campo]: valor, atributo: '' };
                }
                return { ...ef, [campo]: valor };
            }
            return ef;
        }));
    }, []);

    const addEfMat = useCallback(() => setTempEfeitosMat(prev => [...prev, { atributo: '', propriedade: '', valor: '' }]), []);
    const removeEfMat = useCallback((index) => setTempEfeitosMat(prev => prev.filter((_, i) => i !== index)), []);

    const handleImageUpload = useCallback((e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => setTempIconeUrl(reader.result);
            reader.readAsDataURL(file);
        }
    }, []);

    const iniciarEdicaoItem = useCallback((tipo, item) => {
        setEditandoItemTipo(tipo);
        setEditandoId(item.id);
        setTempItem({ ...item });
    }, []);

    const cancelarEdicaoItem = useCallback(() => {
        setEditandoItemTipo(null);
        setEditandoId(null);
        setTempItem({});
    }, []);

    const updateTempItem = useCallback((campo, valor) => {
        setTempItem(prev => ({ ...prev, [campo]: valor }));
    }, []);

    const salvarItem = useCallback(() => {
        updateFicha(f => {
            if (!f.compendioOverrides) f.compendioOverrides = {};
            if (!f.compendioOverrides[editandoItemTipo]) f.compendioOverrides[editandoItemTipo] = {};
            
            const novoId = tempItem.id || `custom_${Date.now()}`;
            const item = { ...tempItem, id: novoId };
            // 🧪 Condição da mesa: só a mecânica válida é gravada (vazia = marcador, sem o campo).
            if (editandoItemTipo === 'condicoes') {
                const mecanica = normalizarMecanica(item.mecanica);
                if (Object.keys(mecanica).length > 0) item.mecanica = mecanica; else delete item.mecanica;
            }
            f.compendioOverrides[editandoItemTipo][novoId] = item;
        });
        salvarFichaSilencioso();
        cancelarEdicaoItem();
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: '📜 O Mestre forjou uma nova lei no Multiverso!' });
    }, [updateFicha, editandoItemTipo, tempItem, cancelarEdicaoItem]);

    const deletarItem = useCallback((tipo, id) => {
        if (!window.confirm("Deseja banir este registo do Multiverso?")) return;
        updateFicha(f => {
            if (!f.compendioOverrides) f.compendioOverrides = {};
            if (!f.compendioOverrides[tipo]) f.compendioOverrides[tipo] = {};
            f.compendioOverrides[tipo][id] = { deletado: true };
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const opcoesPersonagensPorMesa = useMemo(() => {
        return Object.entries(personagens || {}).filter(([n, f]) => { const m = f?.bio?.mesa || 'presente'; return m === mesaGrand || m === 'npc'; }).map(([n]) => n);
    }, [personagens, mesaGrand]);

    const value = useMemo(() => ({
        secaoAtiva, setSecaoAtiva, editandoId, tempNome, setTempNome, tempTitulo, setTempTitulo,
        tempPassiva, setTempPassiva, tempDesc, setTempDesc, tempEfeito, setTempEfeito, tempIconeUrl, setTempIconeUrl,
        tempEfeitosMat, setTempEfeitosMat, tempHabilidadeGrand, setTempHabilidadeGrand, mesaGrand, setMesaGrand, isMestre,
        regulares, extras, todasClasses, grands, overridesCompendio, opcoesPersonagensPorMesa,
        condicoes, elementos, regras, 
        editandoItemTipo, tempItem, iniciarEdicaoItem, cancelarEdicaoItem, updateTempItem, salvarItem, deletarItem,
        handleDefinirGrand, handleAdicionarCandidato, handleRemoverCandidato, handleDefinirIconeGrand,
        limparIconeGrand, iniciarEdicao, salvarEdicao, cancelarEdicao, handleEfMat, addEfMat, removeEfMat, handleImageUpload
    }), [
        secaoAtiva, editandoId, tempNome, tempTitulo, tempPassiva, tempDesc, tempEfeito, tempIconeUrl, tempEfeitosMat, tempHabilidadeGrand, mesaGrand, isMestre, regulares, extras, todasClasses, grands, overridesCompendio, opcoesPersonagensPorMesa, condicoes, elementos, regras, editandoItemTipo, tempItem, iniciarEdicaoItem, cancelarEdicaoItem, updateTempItem, salvarItem, deletarItem, handleDefinirGrand, handleAdicionarCandidato, handleRemoverCandidato, handleDefinirIconeGrand, limparIconeGrand, iniciarEdicao, salvarEdicao, cancelarEdicao, handleEfMat, addEfMat, removeEfMat, handleImageUpload
    ]);

    return <CompendioFormContext.Provider value={value}>{children}</CompendioFormContext.Provider>;
}