import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import useStore from '../../stores/useStore';
import { lerImagemComoBase64 } from '../../services/firebase-storage';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from '../../core/vitals';
import { useFichaAtiva, useCallSaveAtivo } from './FichaAlvoContext';
import AbasCapitulos from './AbasCapitulos';
import ArsenalPanel from '../arsenal/ArsenalPanel';
import EditorBuffs from '../combos/EditorBuffs';
import EstadosGolpeEditor from '../shared/EstadosGolpeEditor';
import SuporteEditor from '../shared/SuporteEditor';
import { acharAlvoParaGravar } from '../shared/alvoDeEditor';
import { blocoDoEstado, estadoEfetivoDaArma } from '../../core/armaEspiritualEfeitos';
import { parseDadoDano } from '../../core/armaEspiritualDano';
import { normalizarSuporte } from '../../core/suporte';
import { descreverBuff } from '../../core/combos';
import { temAcessoArmaEspiritual, resolverAbaVisivel, SELOS_RELICARIO, lerSelosRelicario, partesVisiveisRelicario, parteSeladaParaJogador, parteDoCapitulo, RELIQUIAS, reliquiaEstaEquipada, alternarEquipReliquia, armaTemTerceiroEstagio, trocarReliquias, chaveReliquiaEmUso, reliquiaTemConteudo, temAcessoReliquia } from '../../core/acessoArmaEspiritual';
import { acertarDependentes, cobrarContrato, desligarOQuePerdeuRequisito } from '../../core/custoPorTurno';
import { motivoContratoImpede } from '../../core/contratoArma';
import ArmaFormas from './ArmaFormas';
import { itemQuebrado } from '../../core/durabilidade';
import { dadoPadraoDaReliquia } from '../../core/danoRaridade';
import { ehAEA, oQueFaltaNaEA, preencherEA } from '../../core/relicarioEA';
import { armasAbsorviveis, absorverArmas, danoDaArmaAbsorvida, devolverArmaAbsorvida } from '../../core/absorcaoEA';

// ==========================================
// 🎲 CONSTANTES DE RPG (ITENS E ARMAS)
// ==========================================
const RARIDADES = {
    'comum': { label: '⚪ Comum', cor: '#cccccc' },
    // As do Arsenal e do Catálogo de Itens (core/danoRaridade.js); as de baixo são as antigas da Mochila.
    'rara': { label: '🔵 Rara', cor: '#00aaff' },
    'avançada': { label: '🟣 Avançada', cor: '#aa00ff' },
    'lendaria': { label: '🟠 Lendária', cor: '#ffaa00' },
    'incomum': { label: '🟢 Incomum', cor: '#44ff44' },
    'raro': { label: '🔵 Raro', cor: '#00aaff' },
    'epico': { label: '🟣 Épico', cor: '#aa00ff' },
    'lendario': { label: '🟠 Lendário', cor: '#ffaa00' },
    'mitico': { label: '🔴 Mítico', cor: '#ff003c' },
    'divino': { label: '✨ Divino', cor: '#ffffcc' },
    'singular': { label: '🌌 Singularidade', cor: '#ff00ff' }
};

// 🎲 Relíquia liberada sem dado de dano nenhum começa com o padrão dela (Arma Espiritual / Fantasma Nobre).
const preencherDadoPadrao = (f, chave) => {
    const r = f[chave];
    if (r && temAcessoReliquia(f, chave) && !String(r.danoBase || '').trim()) r.danoBase = dadoPadraoDaReliquia(chave);
};

const ATRIBUTOS_DANO = [
    { value: 'forca', label: 'Força' }, { value: 'destreza', label: 'Destreza' }, { value: 'inteligencia', label: 'Inteligência' },
    { value: 'sabedoria', label: 'Sabedoria' }, { value: 'energiaEsp', label: 'Energia Espiritual' }, { value: 'carisma', label: 'Carisma' },
    { value: 'stamina', label: 'Stamina' }, { value: 'constituicao', label: 'Constituição' }
];

const TIPOS_ARSENAL = [
    { value: 'arma', label: '⚔️ Arma' },
    { value: 'armadura', label: '🛡️ Armadura / Vestimenta' },
    { value: 'acessorio', label: '💍 Acessório / Relíquia Menor' }
];

const TIPOS_SUPRIMENTO = [
    { value: 'consumivel', label: '🧪 Consumível / Poção' },
    { value: 'mundano', label: '🎒 Item Mundano / Recurso' }
];

const CAPITULOS = [
    { id: 'altar', label: 'Altar da Relíquia', icon: '🗡️' },
    { id: 'passivas', label: 'Estigmas & Runas', icon: '🪨' },
    { id: 'formas', label: 'Formas Base', icon: '🌌' },
    { id: 'verdadeiras', label: 'Formas Verdadeiras', icon: '👑' },
    // ⚜️ O Fantasma Nobre tem os mesmos capítulos (da relíquia dele, ficha.fantasmaNobre), com o 3º estágio a mais.
    { id: 'fn-altar', label: 'Altar da Relíquia', icon: '⚜️' },
    { id: 'fn-passivas', label: 'Estigmas & Runas', icon: '🪨' },
    { id: 'fn-formas', label: 'Formas Base', icon: '🌌' },
    { id: 'fn-verdadeiras', label: 'Formas Verdadeiras', icon: '👑' },
    { id: 'arsenal', label: 'Arsenal Místico', icon: '⚔️' },
    { id: 'suprimentos', label: 'Suprimentos & Notas', icon: '🧪' }
];

const CAPITULOS_ARMA_ESPIRITUAL = ['altar', 'passivas', 'formas', 'verdadeiras', 'fn-altar', 'fn-passivas', 'fn-formas', 'fn-verdadeiras'];
const CHAVE_PARTE_RELICARIO = 'rpgRelicarioParte';

// 🔥 Estados da Arma Espiritual/Fantasma Nobre: excludentes entre si (só um conta pro Scouter de
// cada vez -- ver getGlobalMultipliers em core/poder.js e Marcados.jsx). "acesso: null" = sempre
// liberado (Base nunca precisa de permissão do Mestre).
const ESTADOS_ARMA = [
    { id: 'base', label: 'Base', icon: '🌌', cor: '#00aaff', acesso: null },
    { id: 'verdadeira', label: 'Forma Verdadeira', icon: '👑', cor: '#ffcc00', acesso: 'acessoVerdadeira' },
    { id: 'fantasma', label: 'Fantasma Nobre', icon: '⚜️', cor: '#ff003c', acesso: 'acessoFantasma' }
];

// Estágios de cada relíquia: Arma Espiritual vai até a Forma Verdadeira; o Fantasma Nobre tem o 3º estágio.
// Uma Arma Espiritual antiga que ainda guarda o 3º estágio continua mostrando o dele até o Mestre mover.
function estadosDaReliquia(reliquia, arma) {
    const ids = (RELIQUIAS.find(r => r.chave === reliquia) || RELIQUIAS[0]).estados;
    const lista = reliquia === 'armaEspiritual' && armaTemTerceiroEstagio(arma) ? [...ids, 'fantasma'] : ids;
    return ESTADOS_ARMA.filter(e => lista.includes(e.id));
}

function temAcessoAoEstado(arma, estadoId) {
    if (estadoId === 'verdadeira') return arma.acessoVerdadeira !== false;
    if (estadoId === 'fantasma') return !!arma.acessoFantasma;
    return true;
}

// ==========================================
// 🧠 CONTEXTO ISOLADO DO RELICÁRIO
// ==========================================
const RelicarioContext = createContext(null);

export function useRelicario() {
    return useContext(RelicarioContext);
}

export function RelicarioProvider({ children }) {
    // 🔥 GRIMÓRIO DA ENTIDADE: ver o mesmo comentário em Marcados.jsx > MarcadosPanel.
    const { ficha: minhaFicha, updateFicha, nome: meuNome } = useFichaAtiva();
    const isMestre = useStore(s => s.isMestre);
    // 📚 Três partes (Arma Espiritual, Fantasma Nobre, Arsenal & Suprimentos), cada uma lembrando o último capítulo aberto.
    // 🔒 Sem os selos, o jogador só vê Arsenal & Suprimentos (o Mestre vê tudo, com o cadeado à mostra).
    const [parteEscolhida, setParteEscolhida] = useState(() => { try { return localStorage.getItem(CHAVE_PARTE_RELICARIO) || 'arma'; } catch { return 'arma'; } });
    const [abaPorParte, setAbaPorParte] = useState({ arma: 'altar', fantasma: 'fn-altar', arsenal: 'arsenal' });
    const partes = partesVisiveisRelicario(minhaFicha, isMestre);
    const parteAtual = partes.find(p => p.id === parteEscolhida) || partes[0];
    const capitulos = CAPITULOS.filter(c => parteAtual.capitulos.includes(c.id));
    // Relíquia das páginas abertas: 'armaEspiritual' ou 'fantasmaNobre' (no Arsenal, não importa).
    const reliquia = parteAtual.reliquia || 'armaEspiritual';
    const abaAtual = resolverAbaVisivel(abaPorParte[parteAtual.id], capitulos);
    const escolherParte = useCallback((id) => {
        setParteEscolhida(id);
        try { localStorage.setItem(CHAVE_PARTE_RELICARIO, id); } catch { /* sem localStorage */ }
    }, []);
    // Abrir um capítulo leva junto pra parte dele.
    const setAbaAtual = useCallback((id) => {
        const parte = parteDoCapitulo(id);
        if (!parte) return;
        setAbaPorParte(atual => ({ ...atual, [parte]: id }));
        escolherParte(parte);
    }, [escolherParte]);

    const callSave = useCallSaveAtivo();

    useEffect(() => {
        if (minhaFicha && !minhaFicha.armaEspiritual) {
            updateFicha(f => {
                f.armaEspiritual = {
                    nome: '', epiteto: '', cantico: '', danoBase: '',
                    avatarHumano: '', avatarArma: '',
                    passivas: [], runas: [], formas: [], formasVerdadeiras: [],
                    passivasVerdadeira: [], runasVerdadeira: [], passivasFantasma: [], runasFantasma: [],
                    estadoAtivo: 'base', acessoVerdadeira: true, acessoFantasma: false, acessoArma: false
                };
            });
            callSave();
        } else if (isMestre && minhaFicha && minhaFicha.armaEspiritual && typeof minhaFicha.armaEspiritual.acessoArma !== 'boolean') {
            // Ficha antiga sem a flag: grava o valor derivado, pra preparar a Arma não liberar o acesso sem querer.
            const derivado = temAcessoArmaEspiritual(minhaFicha);
            updateFicha(f => { if (f.armaEspiritual) f.armaEspiritual.acessoArma = derivado; });
            callSave();
        }
    }, [minhaFicha, updateFicha, callSave, isMestre]);

    const handleArrayItem = useCallback((chave, acao, index, campo, valor, subIndex = null, subCampo = null) => {
        updateFicha((ficha) => {
            if (chave === 'notas') {
                if (!Array.isArray(ficha.notas)) ficha.notas = [];
                if (acao === 'add') ficha.notas.push({ id: Date.now(), titulo: '', texto: '' });
                else if (acao === 'remove') ficha.notas.splice(index, 1);
                else if (acao === 'update' && ficha.notas[index]) ficha.notas[index][campo] = valor;
                return;
            }

            if (!ficha[reliquia]) ficha[reliquia] = {};
            if (!Array.isArray(ficha[reliquia][chave])) ficha[reliquia][chave] = [];
            const target = ficha[reliquia][chave];
            
            if (acao === 'add') {
                if (chave === 'formas' || chave === 'formasVerdadeiras') target.push({ id: Date.now(), nome: '', dano: '', img: '', configs: [] });
                else target.push({ id: Date.now(), texto: '' });
            } 
            else if (acao === 'remove') target.splice(index, 1);
            else if (acao === 'update') target[index][campo] = valor;
            
            else if (acao === 'add-config') {
                if (!target[index].configs) target[index].configs = [];
                target[index].configs.push({ id: Date.now(), nome: '', desc: '', img: '' });
            }
            else if (acao === 'remove-config') target[index].configs.splice(subIndex, 1);
            else if (acao === 'update-config') target[index].configs[subIndex][subCampo] = valor;
        });
        callSave(); // Ações de botão forçam o save
    }, [updateFicha, callSave, reliquia]);

    const updateItemById = useCallback((id, campo, valor) => {
        const valSeguro = (valor === undefined || (typeof valor === 'number' && isNaN(valor))) ? null : valor;
        updateFicha(f => { 
            if (!f.inventario) f.inventario = [];
            const i = f.inventario.find(x => x.id === id); 
            if (i) i[campo] = valSeguro; 
        });
        // Removemos o callSave daqui para evitar spam. O CampoMagico faz onBlur!
    }, [updateFicha]);

    const removeItemById = useCallback((id) => {
        if(window.confirm('Deitar fora este item para sempre?')) {
            updateFicha(f => {
                const oldM = capturarMaximosAtuais(f);
                if (!f.inventario) f.inventario = [];
                f.inventario = f.inventario.filter(x => x.id !== id);
                desligarOQuePerdeuRequisito(f, { semBloqueio: true });
                rescalarVitaisProporcional(f, oldM);
            });
            callSave();
        }
    }, [updateFicha, callSave]);

    const toggleEquiparById = useCallback((id) => {
        let quebrado = false;
        let contrato = '';
        updateFicha(f => {
            if (!f.inventario) f.inventario = [];
            const i = f.inventario.find(x => x.id === id);
            if (!i) return;
            if (!i.equipado && itemQuebrado(i)) { quebrado = true; return; }
            contrato = i.equipado ? '' : motivoContratoImpede(f, i);
            if (contrato) return;
            const oldM = capturarMaximosAtuais(f);
            i.equipado = !i.equipado;
            desligarOQuePerdeuRequisito(f);
            rescalarVitaisProporcional(f, oldM);
        });
        if (quebrado) { alert('Este item está quebrado. Conserte-o no Arsenal antes de equipar.'); return; }
        if (contrato) { alert(contrato); return; }
        callSave();
    }, [updateFicha, callSave]);

    const addItem = useCallback((tipoPadrao) => {
        updateFicha(f => {
            if (!f.inventario) f.inventario = [];
            f.inventario.push({ 
                id: Date.now(), nome: '', quantidade: 1, peso: 0, desc: '', 
                tipo: tipoPadrao, raridade: 'comum', dano: '', tipoDano: 'Físico', equipado: false 
            });
        });
        callSave();
    }, [updateFicha, callSave]);

    const toggleAcessoArma = useCallback(() => {
        let guardadas = [];
        updateFicha(f => {
            if (!f.armaEspiritual) f.armaEspiritual = {};
            f.armaEspiritual.acessoArma = !temAcessoArmaEspiritual(f);
            preencherDadoPadrao(f, 'armaEspiritual');
            guardadas = cobrarContrato(f); // 📜 com o acesso, a Arma Espiritual pode já entrar em uso
        });
        callSave();
        if (guardadas.length > 0) alert(`Pelo contrato, ${guardadas.join(', ')} saiu da mão.`);
    }, [updateFicha, callSave]);

    // 🔓 Selos (Mestre/Co-Mestre): ter cada relíquia, a Forma Verdadeira de cada uma e o 3º estágio do Fantasma Nobre.
    // Sem acesso ao estágio, o Scouter cai pro de baixo (core/poder.js). Liberar uma relíquia já cobra o contrato dela.
    const toggleSelo = useCallback((id) => {
        if (id === 'arma') { toggleAcessoArma(); return; }
        const selo = SELOS_RELICARIO.find(x => x.id === id);
        if (!selo) return;
        let guardadas = [];
        updateFicha(f => {
            if (!f[selo.reliquia] || typeof f[selo.reliquia] !== 'object') f[selo.reliquia] = {};
            const atual = lerSelosRelicario(f)[id];
            f[selo.reliquia][selo.campo] = !atual;
            if (selo.campo === 'acesso') { preencherDadoPadrao(f, selo.reliquia); guardadas = cobrarContrato(f); }
        });
        callSave();
        if (guardadas.length > 0) alert(`Pelo contrato, ${guardadas.join(', ')} saiu da mão.`);
    }, [toggleAcessoArma, updateFicha, callSave]);

    const value = { 
        minhaFicha, updateFicha, isMestre, meuNome, abaAtual, setAbaAtual, callSave, handleArrayItem, capitulos,
        partes, parteAtual, escolherParte, toggleSelo, reliquia,
        updateItemById, removeItemById, toggleEquiparById, addItem 
    };
    return <RelicarioContext.Provider value={value}>{children}</RelicarioContext.Provider>;
}

// ==========================================
// 🖋️ COMPONENTES VISUAIS BLINDADOS (Iguais ao Marcados.jsx)
// ==========================================
const CampoMagico = ({ valor, onChange, placeholder, styleExtra = {}, type = "text", isNumber = false, disabled = false }) => {
    const { callSave } = useRelicario();
    const [focused, setFocused] = useState(false);
    
    const handleChange = (e) => {
        let val = e.target.value;
        if (isNumber && val !== '') {
            val = val.replace(',', '.');
            let num = Number(val);
            if (!isNaN(num)) val = num; else val = 0;
        }
        onChange(val);
    };

    let displayValue = valor !== undefined && valor !== null ? String(valor) : '';
    let currentType = type;
    if (isNumber && !focused && displayValue !== '') {
        let num = Number(displayValue);
        if (!isNaN(num)) displayValue = num.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
        currentType = 'text';
    } else if (isNumber && focused) { currentType = 'number'; }

    return (
        <input 
            type={currentType} step={isNumber ? "any" : undefined} value={displayValue} onChange={handleChange}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); callSave(); }} 
            placeholder={placeholder} disabled={disabled}
            style={{ background: 'transparent', border: 'none', borderBottom: '1px dashed currentColor', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', fontWeight: 'inherit', fontStyle: 'inherit', outline: 'none', padding: '5px', width: '100%', opacity: disabled ? 0.7 : 1, ...styleExtra }} 
        />
    );
};

const AreaMagica = ({ valor, onChange, placeholder, styleExtra = {}, disabled = false }) => {
    const { callSave } = useRelicario();
    return (
        <textarea 
            value={valor || ''} onChange={e => onChange(e.target.value)} placeholder={placeholder}
            onBlur={callSave} disabled={disabled}
            style={{ width: '100%', minHeight: '60px', background: 'transparent', border: 'none', borderBottom: '2px dotted currentColor', color: 'inherit', fontFamily: 'inherit', padding: '8px', outline: 'none', resize: 'vertical', opacity: disabled ? 0.7 : 1, ...styleExtra }}
        />
    );
};

const ImageUploader = ({ valorAtual, onUploadComplete, placeholder, disabled = false }) => {
    const [loading, setLoading] = useState(false);
    const { callSave } = useRelicario();

    const handleUpload = (e) => {
        const file = e.target.files[0]; if (!file) return;
        setLoading(true);
        lerImagemComoBase64(file)
            .then((dataUrl) => { onUploadComplete(dataUrl); callSave(); })
            .catch((err) => alert(err.message || 'Erro ao ler a imagem!'))
            .finally(() => setLoading(false));
    };

    return (
        <div style={{ position: 'relative', width: '100%', height: '100%', border: valorAtual ? 'none' : '2px dashed currentColor', borderRadius: '8px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.2)' }}>
            {loading ? <span style={{ fontWeight: 'bold' }}>Gravando...</span> :
             valorAtual ? <img src={valorAtual} alt="Imagem" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> :
             <span style={{ opacity: 0.5, fontStyle: 'italic', padding: '20px', textAlign: 'center' }}>{disabled ? '🔒 Somente o Mestre' : placeholder}</span>}

            {!disabled && (
                <label style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', cursor: 'pointer', zIndex: 10 }}>
                    <input type="file" accept="image/*" onChange={handleUpload} style={{ display: 'none' }} />
                </label>
            )}
        </div>
    );
};

function RelicarioNavegacao() {
    const { abaAtual, setAbaAtual, capitulos, partes, parteAtual, escolherParte, isMestre, minhaFicha } = useRelicario();
    // Partes no topo (só quando há mais de uma) e, embaixo, os capítulos da parte em abas.
    return (
        <>
            {partes.length > 1 && (
                <div className="relicario-partes" role="group" aria-label="Partes do Relicário">
                    {partes.map(p => {
                        const ativa = p.id === parteAtual.id;
                        const selada = isMestre && parteSeladaParaJogador(p, minhaFicha);
                        return (
                            <button key={p.id} type="button" data-parte={p.id} data-parte-capitulos={p.capitulos.join(' ')} aria-pressed={ativa}
                                className={`relicario-parte relicario-parte--${p.id}${ativa ? ' ativa' : ''}${selada ? ' relicario-parte--selada' : ''}`}
                                onClick={() => escolherParte(p.id)}
                                title={selada ? 'Selada: o jogador ainda não vê esta parte (libere nos Selos acima).' : undefined}>
                                <span aria-hidden="true">{p.icon}</span> {p.label}
                                {selada && <span className="relicario-parte-selo"><span aria-hidden="true">🔒</span><span className="relicario-sr"> (selada para o jogador)</span></span>}
                            </button>
                        );
                    })}
                </div>
            )}
            {capitulos.length > 1 && <AbasCapitulos capitulos={capitulos} abaAtual={abaAtual} onEscolher={setAbaAtual} rotulo={`Capítulos: ${parteAtual.label}`} />}
        </>
    );
}

// 🎯 Render dos atributos de dano da relíquia aberta (Arma Espiritual ou Fantasma Nobre).
function useRenderDanoAtributos() {
    const { updateFicha, isMestre, callSave, reliquia } = useRelicario();
    const bloqueado = !isMestre;
    const updateArma = (campo, valor) => {
        updateFicha(f => {
            if (!f[reliquia]) f[reliquia] = {};
            f[reliquia][campo] = valor;
        });
    };

    // Atributos que entram na fórmula do dano da EA (soma ou multiplica os dados). Mestre edita; jogador só lê.
    // (função de render, não componente: assim os inputs não remontam a cada digitação)
    // `aoGravar` (opcional): grava a lista em outro lugar (as formas de combate, ArmaFormas.jsx).
    return ({ campoAtributos, lista, dica, aoGravar }) => {
        const itens = Array.isArray(lista) ? lista : [];
        const gravar = aoGravar || ((nova) => { updateArma(campoAtributos, nova); callSave(); });
        const usados = itens.map(a => a.atributo);
        const livres = ATRIBUTOS_DANO.filter(a => !usados.includes(a.value));
        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                {itens.map((a, i) => (
                    <div key={a.atributo} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.85em' }}>
                        <strong>{(ATRIBUTOS_DANO.find(x => x.value === a.atributo) || {}).label || a.atributo}</strong>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: bloqueado ? 'default' : 'pointer' }}>
                            <input type="checkbox" checked={!!a.multiplica} disabled={bloqueado} onChange={e => gravar(itens.map((x, j) => (j === i ? { ...x, multiplica: e.target.checked } : x)))} />
                            multiplica o dano
                        </label>
                        {a.multiplica && (
                            <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                x<input className="input-neon" type="number" min="0" step="any" value={a.fator ?? 1} disabled={bloqueado} style={{ width: 60, padding: 2 }} onChange={e => gravar(itens.map((x, j) => (j === i ? { ...x, fator: parseFloat(e.target.value) || 1 } : x)))} />
                            </label>
                        )}
                        {isMestre && <button onClick={() => gravar(itens.filter((_, j) => j !== i))} style={{ background: 'transparent', border: 'none', color: '#ff003c', cursor: 'pointer', fontWeight: 'bold' }} title="Remover atributo">✖</button>}
                    </div>
                ))}
                {isMestre && livres.length > 0 && (
                    <select className="input-neon" value="" onChange={e => { if (e.target.value) gravar([...itens, { atributo: e.target.value, multiplica: false }]); }} style={{ padding: 4, maxWidth: 220 }}>
                        <option value="">+ Adicionar atributo</option>
                        {livres.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                    </select>
                )}
                {dica && <div style={{ fontSize: '0.7em', opacity: 0.6, fontStyle: 'italic' }}>{dica}</div>}
            </div>
        );
    };
}

// 🔀 Estágios da relíquia aberta (Arma Espiritual: Base / Forma Verdadeira; Fantasma Nobre: + o 3º estágio). Excludentes.
function SeletorEstadoArma() {
    const { minhaFicha, updateFicha, isMestre, callSave, reliquia } = useRelicario();
    const arma = minhaFicha?.[reliquia] || {};
    const estados = estadosDaReliquia(reliquia, arma);
    // 🔥 ESTADOS DA ARMA ESPIRITUAL (Base / Forma Verdadeira / Fantasma Nobre): o dono da ficha
    // troca de estado livremente entre os que já tem acesso -- acesso é concedido pelo Mestre/
    // Co-Mestre nos Selos do topo do Relicário (Forma Verdadeira nasce liberada pra fichas
    // antigas/novas, Fantasma Nobre nasce travado por ser o ápice). O Mestre pode selecionar
    // qualquer estado mesmo sem acesso liberado (override pra casos de RP/NPC). Só o estado ATIVO
    // conta pro Poder do Scouter (ver Capítulo 2 e core/poder.js/Marcados.jsx > getGlobalMultipliers).
    const estadoAtivo = arma.estadoAtivo || 'base';
    // Mesma cascata de fallback usada no cálculo real do Scouter (core/poder.js/Marcados.jsx >
    // getGlobalMultipliers) -- serve só pra avisar o Mestre quando o estado marcado "(ATIVO)" foi
    // selecionado por override e na prática está contando como um estado inferior.
    let estadoEfetivo = estadoAtivo;
    if (estadoEfetivo === 'fantasma' && !temAcessoAoEstado(arma, 'fantasma')) estadoEfetivo = 'verdadeira';
    if (estadoEfetivo === 'verdadeira' && !temAcessoAoEstado(arma, 'verdadeira')) estadoEfetivo = 'base';
    const selecionarEstado = (estadoId) => {
        if (!isMestre && !temAcessoAoEstado(arma, estadoId)) return;
        updateFicha(f => {
            if (!f[reliquia]) f[reliquia] = {};
            f[reliquia].estadoAtivo = estadoId;
        });
        callSave();
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {estados.filter(e => isMestre || e.id !== 'fantasma' || temAcessoAoEstado(arma, 'fantasma') || estadoAtivo === 'fantasma').map(e => {
                    const liberado = isMestre || temAcessoAoEstado(arma, e.id);
                    const ativo = estadoAtivo === e.id;
                    return (
                        <button
                            key={e.id}
                            onClick={() => selecionarEstado(e.id)}
                            disabled={!liberado}
                            title={!liberado ? 'Este estado ainda não foi liberado pelo Mestre/Co-Mestre.' : undefined}
                            style={{
                                padding: '8px 16px', borderRadius: '20px', fontWeight: 'bold', cursor: liberado ? 'pointer' : 'not-allowed',
                                border: `2px solid ${ativo ? e.cor : '#888'}`, background: ativo ? `${e.cor}26` : 'rgba(136,136,136,0.1)',
                                color: ativo ? e.cor : '#888', opacity: liberado ? 1 : 0.5
                            }}
                        >
                            {liberado ? e.icon : '🔒'} {e.label}{ativo ? ' (ATIVO)' : ''}
                        </button>
                    );
                })}
            </div>
            {estadoAtivo !== estadoEfetivo && (
                <div style={{ fontSize: '0.8em', color: '#ffaa00', fontWeight: 'bold', textAlign: 'center' }}>
                    ⚠️ "{ESTADOS_ARMA.find(e => e.id === estadoAtivo)?.label}" foi marcado como ATIVO sem acesso liberado — o Poder do Scouter está contando como "{ESTADOS_ARMA.find(e => e.id === estadoEfetivo)?.label}" até o acesso ser concedido.
                </div>
            )}
            <div style={{ fontSize: '0.75em', opacity: 0.6, fontStyle: 'italic', textAlign: 'center' }}>Os estágios são excludentes — só as Passivas/Runas do estágio ATIVO (Estigmas & Runas) contam pro Poder do Scouter, e só com esta relíquia em uso.</div>
        </div>
    );
}

// ⇄ Mestre/Co-Mestre: passa o conteúdo desta relíquia para a outra (ou troca as duas, se a outra já tiver algo).
// Vai tudo junto: nome, imagens, estágios, passivas, runas, formas, dano, buffs, contrato e o selo de acesso.
function MoverReliquia() {
    const { minhaFicha, updateFicha, callSave, reliquia, escolherParte } = useRelicario();
    const destino = RELIQUIAS.find(r => r.chave !== reliquia);
    const temConteudo = (r) => reliquiaTemConteudo(minhaFicha?.[r]);
    if (!temConteudo(reliquia)) return null;
    const destinoOcupado = temConteudo(destino.chave);
    const sugerir = reliquia === 'armaEspiritual' && armaTemTerceiroEstagio(minhaFicha?.armaEspiritual);
    const mover = () => {
        const nome = minhaFicha?.[reliquia]?.nome || (reliquia === 'fantasmaNobre' ? 'o Fantasma Nobre' : 'a Arma Espiritual');
        const texto = destinoOcupado
            ? `Trocar ${nome} com ${destino.label === 'Fantasma Nobre' ? 'o' : 'a'} ${destino.label} desta ficha? As duas mudam de lugar, com tudo dentro.`
            : `Mover ${nome} para ${destino.label === 'Fantasma Nobre' ? 'o' : 'a'} ${destino.label}? Vai tudo junto (imagens, passivas, formas, dano, buffs e o selo).`;
        if (!window.confirm(texto)) return;
        updateFicha(f => { trocarReliquias(f); });
        callSave();
        escolherParte(destino.chave === 'fantasmaNobre' ? 'fantasma' : 'arma');
    };
    return (
        <div className={`relicario-mover${sugerir ? ' relicario-mover--sugerido' : ''}`}>
            {sugerir && <span>⚜️ Esta arma ainda guarda o 3º estágio (Fantasma Nobre) de antes.</span>}
            <button type="button" className="btn-neon relicario-mover-botao" onClick={mover}>
                {destinoOcupado ? `⇄ Trocar com ${destino.label === 'Fantasma Nobre' ? 'o' : 'a'} ${destino.label}` : `${destino.icon} Mover para ${destino.label === 'Fantasma Nobre' ? 'o' : 'a'} ${destino.label}`}
            </button>
        </div>
    );
}

// 📜 Mestre/Co-Mestre: preenche a EA (Terra 0, LV20) só no que ainda está vazio (cântico, passivas, runas, Formas Base e Verdadeiras).
function PreencherEA() {
    const { minhaFicha, updateFicha, callSave, reliquia } = useRelicario();
    const arma = minhaFicha?.[reliquia];
    if (!arma || !ehAEA(arma)) return null;
    const falta = oQueFaltaNaEA(arma, reliquia);
    if (falta.length === 0) return null;
    const preencher = () => {
        if (!window.confirm(`Preencher ${arma.nome || 'a EA'} com a versão Terra 0 (LV20) do documento?\n\nSó o que está vazio: ${falta.map(f => f.rotulo).join(', ')}.\nNome, epíteto, dano, imagens e os Buffs já escritos ficam como estão (o Poder direto da Runa só entra no estágio que ainda não tem nenhum Buff).`)) return;
        let feitos = [];
        updateFicha(f => { if (f[reliquia]) feitos = preencherEA(f[reliquia], Date.now(), reliquia); });
        if (feitos.length) callSave();
    };
    return (
        <div className="relicario-mover relicario-preencher-ea">
            <span>📜 Faltam {falta.map(f => f.rotulo).join(', ')} da EA (Terra 0, LV20).</span>
            <button type="button" className="btn-neon relicario-mover-botao" onClick={preencher}>📜 Preencher com a EA LV20</button>
        </div>
    );
}

// 👑 Dominação Monárquica (core/absorcaoEA.js): o dono absorve as armas do inventário de raridade menor que a da EA.
// Elas saem do inventário e ficam guardadas na relíquia. As Almas sobem sozinhas a cada golpe com Dano (contador da ficha).
function AbsorverArmasEA() {
    const { minhaFicha, updateFicha, callSave, reliquia } = useRelicario();
    const arma = minhaFicha?.[reliquia];
    if (!arma || !ehAEA(arma)) return null;
    const podem = armasAbsorviveis(minhaFicha, reliquia);
    const guardadas = Array.isArray(arma.armasAbsorvidas) ? arma.armasAbsorvidas : [];
    if (podem.length === 0 && guardadas.length === 0) return null;
    const absorver = () => {
        if (!window.confirm(`Absorver ${podem.length} arma(s) na ${arma.nome || 'EA'}?\n\n${podem.map(i => i.nome || 'Arma').join(', ')}\n\nElas saem do inventário e ficam guardadas na relíquia.`)) return;
        let nomes = [];
        updateFicha(f => { nomes = absorverArmas(f, reliquia, podem.map(i => i.id)); });
        if (nomes.length) callSave();
    };
    const devolver = (indice) => {
        let nome = null;
        updateFicha(f => { nome = devolverArmaAbsorvida(f, reliquia, indice); });
        if (nome) callSave();
    };
    return (
        <div className="relicario-mover relicario-absorver-armas">
            {podem.length > 0 && (
                <>
                    <span>👑 {podem.length} arma(s) do inventário podem ser absorvidas (raridade menor que a da EA).</span>
                    <button type="button" className="btn-neon relicario-mover-botao" onClick={absorver}>👑 Absorver armas</button>
                </>
            )}
            {guardadas.length > 0 && (
                <details className="relicario-armas-absorvidas">
                    <summary>🗡️ Armas absorvidas ({guardadas.length})</summary>
                    <ul>{guardadas.map((g, i) => {
                        const dano = danoDaArmaAbsorvida(g);
                        return (
                            <li key={`${g.id}_${i}`}>
                                {g.nome || 'Arma'} · {g.raridade || 'comum'}{dano ? ` · ${dano}` : ''}
                                <button type="button" className="btn-neon relicario-devolver-arma" onClick={() => devolver(i)}>↩ Devolver ao inventário</button>
                            </li>
                        );
                    })}</ul>
                </details>
            )}
        </div>
    );
}

// ==========================================
// 🗡️ PÁGINA 1: O ALTAR DA RELÍQUIA
// ==========================================
function PaginaAltar() {
    const { minhaFicha, updateFicha, isMestre, callSave, reliquia } = useRelicario();
    const arma = minhaFicha?.[reliquia] || {};
    const ehFantasma = reliquia === 'fantasmaNobre';
    const nomeReliquia = ehFantasma ? 'Fantasma Nobre' : 'Arma Espiritual';

    // Atualiza apenas o estado local, o botão de imagem/texto cuida do save
    const updateArma = (campo, valor) => {
        updateFicha(f => {
            if (!f[reliquia]) f[reliquia] = {};
            f[reliquia][campo] = valor;
        });
    };
    const bloqueado = !isMestre;
    const renderDanoAtributos = useRenderDanoAtributos();

    // 🔥 EQUIPAR/DESEQUIPAR A ARMA ESPIRITUAL (pedido do usuário): campos ausentes (fichas
    // antigas, de antes desta funcionalidade) são tratados como "equipada" e "destravada" -- nunca
    // muda o comportamento de ninguém que já tinha a arma valendo os multiplicadores. Só quando
    // "equipada" (ver core/poder.js/Marcados.jsx > getGlobalMultipliers) as tags MBASE/MGERAL/
    // MFORMAS/MABS/MUNICO escritas nas Passivas/Runas desta página realmente contam pro Poder do
    // Scouter -- desequipada, a arma continua documentada aqui, só para de valer mecanicamente.
    //
    // Normalmente o DONO do personagem decide sozinho quando equipar/desequipar (é a ficha dele,
    // esta página é sempre "a minha própria Arma Espiritual"). "trancadaParaJogador" é uma exceção
    // rara, só o Mestre/Co-Mestre pode ligar/desligar (ex.: casos de RP onde a entidade fica presa
    // numa forma) -- enquanto travada, só o Mestre pode equipar/desequipar por ele.
    // ⚜️ Só uma relíquia em uso por vez: equipar esta guarda a outra (core/acessoArmaEspiritual.js).
    const equipada = reliquiaEstaEquipada(minhaFicha, reliquia);
    const outra = RELIQUIAS.find(r => r.chave !== reliquia);
    const outraEmUso = reliquiaEstaEquipada(minhaFicha, outra.chave);
    const travadaParaJogador = !!arma.trancadaParaJogador;
    const selada = !temAcessoReliquia(minhaFicha, reliquia);
    const podeAlternarEquipar = !selada && (isMestre || !travadaParaJogador);

    const toggleEquipada = () => {
        let guardadas = [];
        updateFicha(f => {
            alternarEquipReliquia(f, reliquia);
            guardadas = acertarDependentes(f).guardadas;
        });
        callSave();
        if (guardadas.length > 0) alert(`Pelo contrato, ${guardadas.join(', ')} saiu da mão.`);
    };

    const toggleTrava = () => {
        updateFicha(f => {
            if (!f[reliquia]) f[reliquia] = {};
            f[reliquia].trancadaParaJogador = !f[reliquia].trancadaParaJogador;
        });
        callSave();
    };

    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '15px', flexWrap: 'wrap' }}>
                <button
                    onClick={toggleEquipada}
                    disabled={!podeAlternarEquipar}
                    title={selada ? 'Selada: libere o selo desta relíquia antes de equipar.' : !podeAlternarEquipar ? 'O Mestre travou este controle -- só ele pode equipar/desequipar esta entidade.' : (!equipada && outraEmUso ? `Equipar guarda ${outra.chave === 'fantasmaNobre' ? 'o' : 'a'} ${outra.label} (só uma relíquia em uso por vez).` : undefined)}
                    style={{
                        padding: '8px 20px', borderRadius: '20px', fontWeight: 'bold', cursor: podeAlternarEquipar ? 'pointer' : 'not-allowed',
                        border: `2px solid ${equipada ? '#00ff88' : '#888'}`, background: equipada ? 'rgba(0,255,136,0.15)' : 'rgba(136,136,136,0.1)',
                        color: equipada ? '#00ff88' : '#888', opacity: podeAlternarEquipar ? 1 : 0.6
                    }}
                >
                    {selada ? '🔒 SELADA (libere o selo para equipar)' : equipada ? `${ehFantasma ? '⚜️' : '🗡️'} EQUIPADA (multiplicadores ativos)` : (outraEmUso ? `📦 GUARDADA (em uso: ${outra.label})` : '📦 DESEQUIPADA (multiplicadores inativos)')}
                </button>
                {isMestre && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8em', opacity: 0.75, cursor: 'pointer' }}>
                        <input type="checkbox" checked={travadaParaJogador} onChange={toggleTrava} />
                        🔒 Impedir o jogador de equipar/desequipar sozinho (caso especial de RP)
                    </label>
                )}
            </div>
            <SeletorEstadoArma />
            {isMestre && <MoverReliquia />}
            {isMestre && <PreencherEA />}
            <AbsorverArmasEA />
            {!isMestre && !ehFantasma && armaTemTerceiroEstagio(arma) && (
                <div className="relicario-aviso-mover">⚜️ Esta arma ainda guarda o 3º estágio (Fantasma Nobre) de antes. O Mestre pode movê-la para a parte do Fantasma Nobre.</div>
            )}
            <div style={{ textAlign: 'center', padding: '20px', border: '3px double currentColor', background: 'rgba(0,0,0,0.03)', borderRadius: '8px' }}>
                <CampoMagico valor={arma.nome} onChange={v => updateArma('nome', v)} placeholder={ehFantasma ? 'Nome do Fantasma Nobre (Ex: EA - Scathach Tilith)' : 'Nome da Arma Espiritual (Ex: Merodarch)'} disabled={bloqueado} styleExtra={{ fontSize: '2.5em', fontWeight: '900', textAlign: 'center', color: '#ff003c', letterSpacing: '2px', border: 'none' }} />
                <CampoMagico valor={arma.epiteto} onChange={v => updateArma('epiteto', v)} placeholder="Epíteto (Ex: Soberania da Rainha)" disabled={bloqueado} styleExtra={{ fontSize: '1.2em', fontStyle: 'italic', textAlign: 'center', color: 'currentColor', border: 'none', opacity: 0.8 }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <div style={{ border: '1px dashed currentColor', padding: '15px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)' }}>
                        <h3 style={{ margin: '0 0 10px 0', fontSize: '1.1em', opacity: 0.8 }}>📜 Cântico de Invocação</h3>
                        <AreaMagica valor={arma.cantico} onChange={v => updateArma('cantico', v)} placeholder={"Ex: I am the bone of my sword...\nUnknown to life,\nBut known for death."} disabled={bloqueado} styleExtra={{ minHeight: '180px', fontStyle: 'italic', fontSize: '1.1em', lineHeight: '1.5', border: 'none', background: 'transparent' }} />
                    </div>
                    <div style={{ border: '2px solid currentColor', padding: '15px', borderRadius: '8px', background: 'rgba(0,0,0,0.05)' }}>
                        <h3 style={{ margin: '0 0 10px 0', fontSize: '1.1em', color: '#ff003c' }}>💥 Dano Base {ehFantasma ? 'do Fantasma Nobre' : 'da Arma Espiritual'}</h3>
                        <CampoMagico valor={arma.danoBase} onChange={v => updateArma('danoBase', v)} placeholder={`Ex: ${dadoPadraoDaReliquia(reliquia)}`} disabled={bloqueado} styleExtra={{ fontSize: '1.3em', fontWeight: 'bold' }} />
                        {!bloqueado && !parseDadoDano(arma.danoBase) && (
                            <button type="button" className="registro-botao" onClick={() => { updateArma('danoBase', dadoPadraoDaReliquia(reliquia)); callSave(); }}>Usar o padrão ({dadoPadraoDaReliquia(reliquia)})</button>
                        )}
                        <div style={{ fontSize: '0.75em', opacity: 0.7, fontStyle: 'italic', margin: '6px 0 10px' }}>
                            Só o dado vale (ex.: 250d8) e só com a arma equipada. Atributos extras, abaixo.
                            {parseDadoDano(arma.danoBase)?.ignorouResto && <span style={{ color: '#ffaa00' }}> O texto além do dado é ignorado; use os atributos.</span>}
                        </div>
                        {renderDanoAtributos({ campoAtributos: 'danoAtributos', lista: arma.danoAtributos })}
                        {estadosDaReliquia(reliquia, arma).filter(e => e.id !== 'base').map(info => {
                            const sufixo = info.id === 'fantasma' ? 'Fantasma' : 'Verdadeira';
                            return (
                                <div key={info.id} style={{ marginTop: '12px', paddingTop: '10px', borderTop: `1px dotted ${info.cor}` }}>
                                    <div style={{ fontSize: '0.85em', fontWeight: 'bold', color: info.cor, marginBottom: '4px' }}>{info.icon} Dano {info.id === 'fantasma' ? 'do 3º estágio (Fantasma Nobre)' : 'da Forma Verdadeira'}</div>
                                    <CampoMagico valor={arma['danoBase' + sufixo]} onChange={v => updateArma('danoBase' + sufixo, v)} placeholder="vazio = usa o da Base" disabled={bloqueado} />
                                    {renderDanoAtributos({ campoAtributos: 'danoAtributos' + sufixo, lista: arma['danoAtributos' + sufixo], dica: 'vazio = usa os atributos da Base' })}
                                </div>
                            );
                        })}
                        <ArmaFormas ficha={minhaFicha} updateFicha={updateFicha} salvar={callSave} podeEditar={isMestre} podeTrocar={podeAlternarEquipar} renderAtributos={renderDanoAtributos} chave={reliquia} />
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '15px' }}>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <h3 style={{ margin: 0, fontSize: '1em', textAlign: 'center', opacity: 0.8 }}>Forma Humanoide</h3>
                        <div style={{ flex: 1, minHeight: '300px' }}><ImageUploader valorAtual={arma.avatarHumano} onUploadComplete={v => updateArma('avatarHumano', v)} placeholder="Retrato Humanoide 📸" disabled={bloqueado} /></div>
                    </div>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <h3 style={{ margin: 0, fontSize: '1em', textAlign: 'center', opacity: 0.8 }}>Forma Espada</h3>
                        <div style={{ flex: 1, minHeight: '300px' }}><ImageUploader valorAtual={arma.avatarArma} onUploadComplete={v => updateArma('avatarArma', v)} placeholder="Retrato da Lâmina 📸" disabled={bloqueado} /></div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ==========================================
// 🪨 PÁGINA 2: ESTIGMAS & RUNAS
// ==========================================
// 🔥 Campos de Passivas/Runas de cada estado -- excludentes entre si no Scouter (ver
// getGlobalMultipliers em core/poder.js e Marcados.jsx). Base usa os campos originais
// (passivas/runas) por compatibilidade com fichas antigas.
const CAMPOS_PASSIVAS_POR_ESTADO = {
    base: { passivas: 'passivas', runas: 'runas' },
    verdadeira: { passivas: 'passivasVerdadeira', runas: 'runasVerdadeira' },
    fantasma: { passivas: 'passivasFantasma', runas: 'runasFantasma' }
};

// Passivas, Runas e Buffs reais de UM estado (Estigmas & Runas usa Base/Verdadeira; o Fantasma Nobre usa o dele).
function ListasDoEstado({ estado }) {
    const { minhaFicha, handleArrayItem, isMestre, reliquia } = useRelicario();
    const arma = minhaFicha?.[reliquia] || {};
    const bloqueado = !isMestre;
    const estadoInfo = ESTADOS_ARMA.find(e => e.id === estado) || ESTADOS_ARMA[0];
    const campos = CAMPOS_PASSIVAS_POR_ESTADO[estado] || CAMPOS_PASSIVAS_POR_ESTADO.base;
    return (
        <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(350px, 100%), 1fr))', gap: '30px' }}>
                <div style={{ border: '1px dashed currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px dotted currentColor', paddingBottom: '10px' }}>
                        <h2 style={{ margin: 0, fontSize: '1.4em', color: '#00ffcc' }}>✨ Passivas ({estadoInfo.label})</h2>
                        {isMestre && <button onClick={() => handleArrayItem(campos.passivas, 'add')} style={{ background: 'transparent', border: '1px solid currentColor', color: 'inherit', padding: '5px 10px', cursor: 'pointer' }}>+ Inscrever</button>}
                    </div>
                    {/* 🔮 Escrever "MGERAL: +50", "MBASE: +20", "MFORMAS: +10", "MABS: +5" ou "MUNICO: 2"
                        em qualquer Passiva/Runa conta de verdade no Poder Calculado pelo Scouter, igual
                        já funciona em Poderes/Habilidades/Transformações/Magias/Itens (ver
                        core/poder.js e Marcados.jsx > getGlobalMultipliers). */}
                    <div style={{ fontSize: '0.75em', opacity: 0.6, fontStyle: 'italic', marginBottom: '10px' }}>Dica: escrever "MGERAL: +50" (ou MBASE/MFORMAS/MABS/MUNICO) no texto conta pro Poder do Scouter.</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {(arma[campos.passivas] || []).map((p, i) => (
                            <div key={p.id} style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                                <span style={{ fontSize: '1.5em', opacity: 0.5 }}>-</span>
                                <AreaMagica valor={p.texto} onChange={v => handleArrayItem(campos.passivas, 'update', i, 'texto', v)} placeholder="Ex: EA pode absorver armas... (ou MGERAL: +50)" disabled={bloqueado} styleExtra={{ minHeight: '40px', padding: '5px' }} />
                                {isMestre && <button onClick={() => { if(window.confirm('Apagar?')) handleArrayItem(campos.passivas, 'remove', i); }} style={{ background: 'transparent', border: 'none', color: '#ff003c', cursor: 'pointer', fontWeight: 'bold' }}>✖</button>}
                            </div>
                        ))}
                    </div>
                </div>
                <div style={{ border: '1px dashed currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px dotted currentColor', paddingBottom: '10px' }}>
                        <h2 style={{ margin: 0, fontSize: '1.4em', color: '#ff00ff' }}>🔮 Runas & Multiplicadores ({estadoInfo.label})</h2>
                        {isMestre && <button onClick={() => handleArrayItem(campos.runas, 'add')} style={{ background: 'transparent', border: '1px solid currentColor', color: 'inherit', padding: '5px 10px', cursor: 'pointer' }}>+ Inscrever</button>}
                    </div>
                    <div style={{ fontSize: '0.75em', opacity: 0.6, fontStyle: 'italic', marginBottom: '10px' }}>Dica: escrever "MGERAL: +50" (ou MBASE/MFORMAS/MABS/MUNICO) no texto conta pro Poder do Scouter.</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {(arma[campos.runas] || []).map((r, i) => (
                            <div key={r.id} style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                                <span style={{ fontSize: '1.5em', opacity: 0.5 }}>•</span>
                                <AreaMagica valor={r.texto} onChange={v => handleArrayItem(campos.runas, 'update', i, 'texto', v)} placeholder="Ex: EA multiplica o dano em 10x... (ou MGERAL: +50)" disabled={bloqueado} styleExtra={{ minHeight: '40px', padding: '5px' }} />
                                {isMestre && <button onClick={() => { if(window.confirm('Apagar?')) handleArrayItem(campos.runas, 'remove', i); }} style={{ background: 'transparent', border: 'none', color: '#ff003c', cursor: 'pointer', fontWeight: 'bold' }}>✖</button>}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <BlocoEfeitosReais estado={estado} />
        </>
    );
}

function PaginaPassivas() {
    const { minhaFicha, reliquia } = useRelicario();
    const arma = minhaFicha?.[reliquia] || {};
    const estados = estadosDaReliquia(reliquia, arma);
    // O estágio que conta de verdade, se ESTA relíquia é a que está em uso (null = guardada, desequipada ou selada).
    const emVigor = chaveReliquiaEmUso(minhaFicha) === reliquia ? estadoEfetivoDaArma(minhaFicha) : null;
    const [abaEstado, setAbaEstado] = useState(estados.some(e => e.id === emVigor) ? emVigor : 'base');
    const estadoInfo = ESTADOS_ARMA.find(e => e.id === abaEstado) || ESTADOS_ARMA[0];

    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="relicario-estados" role="group" aria-label={reliquia === 'fantasmaNobre' ? 'Estágio do Fantasma Nobre' : 'Estágio da Arma Espiritual'}>
                {estados.map(e => (
                    <button
                        key={e.id}
                        type="button"
                        aria-pressed={abaEstado === e.id}
                        onClick={() => setAbaEstado(e.id)}
                        style={{
                            padding: '6px 14px', borderRadius: '16px', fontWeight: 'bold', cursor: 'pointer',
                            border: `2px solid ${e.cor}`, background: abaEstado === e.id ? `${e.cor}26` : 'transparent',
                            color: e.cor, opacity: abaEstado === e.id ? 1 : 0.6
                        }}
                    >
                        {e.icon} {e.label}{emVigor === e.id ? ' ● ATIVO' : ''}
                    </button>
                ))}
            </div>
            <div style={{ fontSize: '0.75em', opacity: 0.6, fontStyle: 'italic', textAlign: 'center' }}>
                {emVigor === null
                    ? `Esta relíquia não está em uso (guardada, desequipada ou selada) — as tags abaixo ficam guardadas até ela voltar a valer.`
                    : emVigor === abaEstado
                        ? `Este é o estágio ATIVO no momento — as tags abaixo contam pro Poder do Scouter.`
                        : `Este estágio não está ativo agora — as tags abaixo ficam guardadas, mas só passam a contar quando "${estadoInfo.label}" estiver em vigor (Altar da Relíquia).`}
            </div>
            <ListasDoEstado estado={abaEstado} />
        </div>
    );
}

// ⚔️ Buffs e Debuffs reais de um estado da arma (ficha.armaEspiritual.efeitosEstados[estado], ver core/armaEspiritualEfeitos.js):
// só o estado em vigor vale, com a arma equipada. Mestre edita; jogador só lê.
function BlocoEfeitosReais({ estado }) {
    const { minhaFicha, updateFicha, callSave, isMestre, reliquia } = useRelicario();
    const info = ESTADOS_ARMA.find(e => e.id === estado) || ESTADOS_ARMA[0];
    const bloco = blocoDoEstado(minhaFicha, estado, reliquia);
    const buffs = Array.isArray(bloco.efeitos) ? bloco.efeitos : [];
    const aplica = Array.isArray(bloco.aplicaEstados) ? bloco.aplicaEstados : [];
    const suporte = normalizarSuporte(bloco.suporte);

    const gravarBuffs = useCallback((lista) => {
        updateFicha((f) => {
            const alvo = acharAlvoParaGravar(f, reliquia, null, estado);
            alvo.efeitos = lista;
        });
        callSave();
    }, [updateFicha, callSave, estado, reliquia]);

    return (
        <div data-testid="bloco-efeitos-reais" style={{ border: `1px dashed ${info.cor}`, padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '1.3em', color: info.cor }}>⚔️ Buffs e Debuffs reais ({info.label})</h2>
            <div style={{ fontSize: '0.75em', opacity: 0.6, fontStyle: 'italic' }}>
                Valem de verdade (dano, acerto, CA...) enquanto esta relíquia está em uso e "{info.label}" é o estágio em vigor.
            </div>
            {isMestre ? (
                <>
                    <EditorBuffs buffs={buffs} onChange={gravarBuffs} rotulo="Buffs enquanto equipada" comPoderDireto />
                    <EstadosGolpeEditor colecao={reliquia} estado={estado} />
                    <SuporteEditor colecao={reliquia} estado={estado} />
                </>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div><strong>Buffs:</strong> {buffs.length ? buffs.map(b => descreverBuff(b)).join(' • ') : 'nenhum'}</div>
                    <div><strong>Estados que aplica ao acertar:</strong> {aplica.length ? aplica.map(e => `${e.id} x${e.stacks || 1}`).join(' • ') : 'nenhum'}</div>
                    <div><strong>Cura e Buffs de suporte:</strong> {suporte ? `${suporte.modo === 'passivo' ? 'passivo' : 'de uso'}${suporte.buffs && suporte.buffs.length ? ` — ${suporte.buffs.map(b => descreverBuff(b)).join(' • ')}` : ''}` : 'nenhum'}</div>
                </div>
            )}
        </div>
    );
}

// ==========================================
// 🌌 PÁGINA 3: FORMAS BASE
// ==========================================
function PaginaFormas() {
    const { minhaFicha, handleArrayItem, isMestre, reliquia } = useRelicario();
    const arma = minhaFicha?.[reliquia] || {};
    const bloqueado = !isMestre;

    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid currentColor', paddingBottom: '10px' }}>
                <h2 style={{ margin: 0, fontSize: '1.8em', color: '#00aaff' }}>🌌 Formas Base da Lâmina</h2>
                {isMestre && <button onClick={() => handleArrayItem('formas', 'add')} style={{ padding: '10px 20px', background: 'transparent', border: '2px solid currentColor', color: 'inherit', fontWeight: 'bold', cursor: 'pointer', borderRadius: '4px' }}>+ CRIAR FORMA BASE</button>}
            </div>
            {(arma.formas || []).map((forma, i) => (
                <div key={forma.id} style={{ border: '2px double currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,170,255,0.03)', position: 'relative' }}>
                    {isMestre && <button onClick={() => { if(window.confirm('Destruir Forma?')) handleArrayItem('formas', 'remove', i); }} style={{ position: 'absolute', top: '10px', right: '10px', background: 'transparent', border: 'none', color: '#ff003c', fontSize: '1.2em', cursor: 'pointer' }}>✖</button>}
                    <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '20px' }}>
                        <div style={{ flex: '0 0 150px', height: '200px' }}><ImageUploader valorAtual={forma.img} onUploadComplete={v => handleArrayItem('formas', 'update', i, 'img', v)} placeholder="Foto Forma 📸" disabled={bloqueado} /></div>
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <CampoMagico valor={forma.nome} onChange={v => handleArrayItem('formas', 'update', i, 'nome', v)} placeholder="Ex: 1ª Forma: Pecados" disabled={bloqueado} styleExtra={{ fontSize: '1.5em', fontWeight: 'bold', color: '#00aaff' }} />
                            <CampoMagico valor={forma.dano} onChange={v => handleArrayItem('formas', 'update', i, 'dano', v)} placeholder="Dano Adicional (Ex: 36d4)" disabled={bloqueado} styleExtra={{ fontSize: '1.1em', fontWeight: 'bold' }} />
                            <div style={{ marginTop: '15px', borderTop: '1px dashed currentColor', paddingTop: '15px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                    <h4 style={{ margin: 0, opacity: 0.8 }}>Sub-Configurações Elementais</h4>
                                    {isMestre && <button onClick={() => handleArrayItem('formas', 'add-config', i)} style={{ background: 'transparent', border: '1px solid currentColor', color: 'inherit', padding: '4px 8px', fontSize: '0.8em', cursor: 'pointer' }}>+ Sub-Configuração</button>}
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                                    {(forma.configs || []).map((cfg, cIdx) => (
                                        <div key={cfg.id} style={{ display: 'flex', gap: '15px', background: 'rgba(0,0,0,0.05)', padding: '10px', borderRadius: '6px', position: 'relative' }}>
                                            {isMestre && <button onClick={() => { if(window.confirm('Apagar?')) handleArrayItem('formas', 'remove-config', i, null, null, cIdx); }} style={{ position: 'absolute', top: '5px', right: '5px', background: 'transparent', border: 'none', color: '#ff003c', cursor: 'pointer' }}>✖</button>}
                                            <div style={{ flex: '0 0 80px', height: '100px' }}><ImageUploader valorAtual={cfg.img} onUploadComplete={v => handleArrayItem('formas', 'update-config', i, null, v, cIdx, 'img')} placeholder="Lâmina 📸" disabled={bloqueado} /></div>
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                                <CampoMagico valor={cfg.nome} onChange={v => handleArrayItem('formas', 'update-config', i, null, v, cIdx, 'nome')} placeholder="Ex: Tiamat Branca-Gelo" disabled={bloqueado} styleExtra={{ fontWeight: 'bold', fontSize: '1.1em', color: 'inherit' }} />
                                                <AreaMagica valor={cfg.desc} onChange={v => handleArrayItem('formas', 'update-config', i, null, v, cIdx, 'desc')} placeholder="Efeitos específicos..." disabled={bloqueado} styleExtra={{ minHeight: '40px', fontSize: '0.9em' }} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ))}
            {(!arma.formas || arma.formas.length === 0) && <div style={{ textAlign: 'center', opacity: 0.5, fontStyle: 'italic', padding: '40px' }}>A Lâmina ainda não despertou nenhuma Forma Base.</div>}
        </div>
    );
}

// ==========================================
// 👑 PÁGINA 4: FORMAS VERDADEIRAS
// ==========================================
function PaginaFormasVerdadeiras() {
    const { minhaFicha, handleArrayItem, isMestre, reliquia } = useRelicario();
    const arma = minhaFicha?.[reliquia] || {};
    const bloqueado = !isMestre;

    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #ffcc00', paddingBottom: '10px' }}>
                <h2 style={{ margin: 0, fontSize: '1.8em', color: '#ffcc00' }}>👑 Formas Verdadeiras (O Ápice)</h2>
                {isMestre && <button onClick={() => handleArrayItem('formasVerdadeiras', 'add')} style={{ padding: '10px 20px', background: 'transparent', border: '2px solid #ffcc00', color: '#ffcc00', fontWeight: 'bold', cursor: 'pointer', borderRadius: '4px' }}>+ DESPERTAR FORMA VERDADEIRA</button>}
            </div>
            {(arma.formasVerdadeiras || []).map((forma, i) => (
                <div key={forma.id} style={{ border: '2px double #ffcc00', padding: '20px', borderRadius: '8px', background: 'rgba(255,204,0,0.05)', position: 'relative' }}>
                    {isMestre && <button onClick={() => { if(window.confirm('Destruir Forma Verdadeira?')) handleArrayItem('formasVerdadeiras', 'remove', i); }} style={{ position: 'absolute', top: '10px', right: '10px', background: 'transparent', border: 'none', color: '#ff003c', fontSize: '1.2em', cursor: 'pointer' }}>✖</button>}
                    <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '20px' }}>
                        <div style={{ flex: '0 0 150px', height: '200px' }}><ImageUploader valorAtual={forma.img} onUploadComplete={v => handleArrayItem('formasVerdadeiras', 'update', i, 'img', v)} placeholder="Foto Forma 📸" disabled={bloqueado} /></div>
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            <CampoMagico valor={forma.nome} onChange={v => handleArrayItem('formasVerdadeiras', 'update', i, 'nome', v)} placeholder="Ex: 1 Forma Verdadeira: Pecados" disabled={bloqueado} styleExtra={{ fontSize: '1.5em', fontWeight: 'bold', color: '#ff003c' }} />
                            <CampoMagico valor={forma.dano} onChange={v => handleArrayItem('formasVerdadeiras', 'update', i, 'dano', v)} placeholder="Dano Colossal (Ex: 120d4 + Des + E.E)" disabled={bloqueado} styleExtra={{ fontSize: '1.1em', fontWeight: 'bold', color: '#ffcc00' }} />
                            <div style={{ marginTop: '15px', borderTop: '1px dashed #ffcc00', paddingTop: '15px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                    <h4 style={{ margin: 0, opacity: 0.9, color: '#ffcc00' }}>Sub-Configurações Supremas</h4>
                                    {isMestre && <button onClick={() => handleArrayItem('formasVerdadeiras', 'add-config', i)} style={{ background: 'transparent', border: '1px solid #ffcc00', color: '#ffcc00', padding: '4px 8px', fontSize: '0.8em', cursor: 'pointer' }}>+ Sub-Configuração</button>}
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                                    {(forma.configs || []).map((cfg, cIdx) => (
                                        <div key={cfg.id} style={{ display: 'flex', gap: '15px', background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '6px', position: 'relative', border: '1px solid #ffcc0040' }}>
                                            {isMestre && <button onClick={() => { if(window.confirm('Apagar?')) handleArrayItem('formasVerdadeiras', 'remove-config', i, null, null, cIdx); }} style={{ position: 'absolute', top: '5px', right: '5px', background: 'transparent', border: 'none', color: '#ff003c', cursor: 'pointer' }}>✖</button>}
                                            <div style={{ flex: '0 0 80px', height: '100px' }}><ImageUploader valorAtual={cfg.img} onUploadComplete={v => handleArrayItem('formasVerdadeiras', 'update-config', i, null, v, cIdx, 'img')} placeholder="Lâmina 📸" disabled={bloqueado} /></div>
                                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                                <CampoMagico valor={cfg.nome} onChange={v => handleArrayItem('formasVerdadeiras', 'update-config', i, null, v, cIdx, 'nome')} placeholder="Ex: Variante Verdadeira" disabled={bloqueado} styleExtra={{ fontWeight: 'bold', fontSize: '1.1em', color: '#ffcc00' }} />
                                                <AreaMagica valor={cfg.desc} onChange={v => handleArrayItem('formasVerdadeiras', 'update-config', i, null, v, cIdx, 'desc')} placeholder="Efeitos específicos..." disabled={bloqueado} styleExtra={{ minHeight: '40px', fontSize: '0.9em' }} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ))}
            {(!arma.formasVerdadeiras || arma.formasVerdadeiras.length === 0) && <div style={{ textAlign: 'center', opacity: 0.5, fontStyle: 'italic', padding: '40px' }}>Nenhuma Forma Verdadeira foi revelada ainda.</div>}
        </div>
    );
}

// ==========================================
// ⚔️ PÁGINA 5: ARSENAL MÍSTICO
// ==========================================
function PaginaArsenal() {
    // O Arsenal completo (forja de equipamentos com efeitos, Bônus, dados de dano, Formas e equipar) mora aqui desde que a
    // aba Inventário saiu do menu; grava na ficha da entidade em foco (Mestre vendo o Grimório de alguém inclusive).
    return (
        <div className="fade-in">
            <p className="relicario-arsenal-dica">⚔️ Arsenal Místico & Relíquias — armas equipadas aqui podem ser vinculadas a Habilidades na Página 1.</p>
            <ArsenalPanel />
        </div>
    );
}

// ==========================================
// 🧪 PÁGINA 6: SUPRIMENTOS E NOTAS
// ==========================================
function PaginaSuprimentos() {
    const { minhaFicha, updateItemById, removeItemById, addItem, handleArrayItem, callSave } = useRelicario();
    const inventario = minhaFicha?.inventario || [];
    
    const suprimentos = inventario.filter(i => ['consumivel', 'mundano'].includes(i.tipo));

    // 🔥 BLINDAGEM DO NOTAS PARA EVITAR CRASH 🔥
    const notasArray = Array.isArray(minhaFicha?.notas) ? minhaFicha.notas : [];

    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
            
            {/* INVENTÁRIO COMUM */}
            <div style={{ border: '2px solid currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px dotted currentColor', paddingBottom: '10px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.5em' }}>🧪 Mochila & Suprimentos</h2>
                    <button onClick={() => addItem('consumivel')} style={{ padding: '8px 15px', background: 'transparent', border: '1px solid currentColor', color: 'inherit', fontWeight: 'bold', cursor: 'pointer' }}>+ Novo Suprimento</button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {suprimentos.map(item => {
                        const rData = RARIDADES[item.raridade] || RARIDADES['comum'];
                        return (
                            <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: 'rgba(0,0,0,0.03)', padding: '10px 15px', borderRadius: '6px', borderLeft: `4px solid ${rData.cor}` }}>
                                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <CampoMagico valor={item.nome} onChange={v => updateItemById(item.id, 'nome', v)} placeholder="Nome da Poção/Item" styleExtra={{ flex: '1 1 200px', fontWeight: 'bold', fontSize: '1.1em', color: rData.cor }} />
                                    
                                    <select value={item.tipo || 'consumivel'} onChange={e => { updateItemById(item.id, 'tipo', e.target.value); callSave(); }} style={{ background: 'transparent', color: 'inherit', border: 'none', borderBottom: '1px dotted currentColor', outline: 'none', fontFamily: 'inherit' }}>
                                        {TIPOS_SUPRIMENTO.map(opt => <option key={opt.value} value={opt.value} style={{color: '#000'}}>{opt.label}</option>)}
                                    </select>

                                    <select value={item.raridade || 'comum'} onChange={e => { updateItemById(item.id, 'raridade', e.target.value); callSave(); }} style={{ background: 'transparent', color: rData.cor, border: 'none', borderBottom: '1px dotted currentColor', outline: 'none', fontWeight: 'bold', fontFamily: 'inherit' }}>
                                        {Object.entries(RARIDADES).map(([k, v]) => <option key={k} value={k} style={{color: '#000'}}>{v.label}</option>)}
                                    </select>
                                    
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><span style={{ fontSize: '0.8em', opacity: 0.7 }}>Qtd:</span><CampoMagico valor={item.quantidade} onChange={v => updateItemById(item.id, 'quantidade', v)} isNumber={true} type="number" styleExtra={{ width: '40px', textAlign: 'center' }} /></div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}><span style={{ fontSize: '0.8em', opacity: 0.7 }}>Kg:</span><CampoMagico valor={item.peso} onChange={v => updateItemById(item.id, 'peso', v)} isNumber={true} type="number" step="0.1" styleExtra={{ width: '40px', textAlign: 'center' }} /></div>
                                    <button onClick={() => removeItemById(item.id)} style={{ background: 'transparent', border: 'none', color: '#ff003c', cursor: 'pointer', fontWeight: 'bold', fontSize: '1.2em' }}>✖</button>
                                </div>
                                <AreaMagica valor={item.desc} onChange={v => updateItemById(item.id, 'desc', v)} placeholder="Efeito da poção ou utilidade..." styleExtra={{ minHeight: '30px', fontSize: '0.85em' }} />
                                {item.tipo === 'consumivel' && <SuporteEditor colecao="inventario" itemId={item.id} />}
                            </div>
                        );
                    })}
                    {suprimentos.length === 0 && <div style={{ textAlign: 'center', opacity: 0.5, fontStyle: 'italic', padding: '10px' }}>Sem poções ou suprimentos.</div>}
                </div>
            </div>

            {/* BLOCO DE NOTAS DA CAMPANHA */}
            <div style={{ border: '2px solid currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px dotted currentColor', paddingBottom: '10px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.5em' }}>📝 Diário de Bordo & Anotações</h2>
                    <button onClick={() => handleArrayItem('notas', 'add')} style={{ padding: '8px 15px', background: 'transparent', border: '1px solid currentColor', color: 'inherit', fontWeight: 'bold', cursor: 'pointer' }}>+ Nova Folha</button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '20px' }}>
                    {notasArray.map((nota, i) => (
                        <div key={nota.id} style={{ position: 'relative', background: 'rgba(0,0,0,0.05)', padding: '15px', borderRadius: '6px', borderTop: '3px solid currentColor', boxShadow: '2px 2px 10px rgba(0,0,0,0.1)' }}>
                            <button onClick={() => { if(window.confirm('Queimar folha?')) handleArrayItem('notas', 'remove', i); }} style={{ position: 'absolute', top: '5px', right: '5px', background: 'transparent', border: 'none', color: '#ff003c', cursor: 'pointer', fontWeight: 'bold' }}>✖</button>
                            <CampoMagico valor={nota.titulo} onChange={v => handleArrayItem('notas', 'update', i, 'titulo', v)} placeholder="Título da Nota (Ex: Pista do Dragão)" styleExtra={{ fontWeight: 'bold', fontSize: '1.1em', marginBottom: '10px', paddingRight: '20px' }} />
                            <AreaMagica valor={nota.texto} onChange={v => handleArrayItem('notas', 'update', i, 'texto', v)} placeholder="Escreva as suas descobertas, nomes de NPCs, charadas..." styleExtra={{ minHeight: '120px', fontSize: '0.9em', fontStyle: 'italic', background: 'transparent', border: 'none' }} />
                        </div>
                    ))}
                    {notasArray.length === 0 && <div style={{ textAlign: 'center', opacity: 0.5, fontStyle: 'italic', padding: '20px', gridColumn: '1 / -1' }}>Nenhuma anotação gravada neste diário.</div>}
                </div>
            </div>

        </div>
    );
}

// ==========================================
// 🚀 O RENDERIZADOR PRINCIPAL DO LIVRO
// ==========================================
export default function RelicarioPanel() {
    return (
        <RelicarioProvider>
            <div className="ficha-papel" style={{ width: '100%', paddingBottom: '30px' }}>
                <SelosRelicario />
                <RelicarioNavegacao />
                <ConteudoDinamico />
            </div>
        </RelicarioProvider>
    );
}

// 🔓 Só o Mestre/Co-Mestre: os três selos do personagem (Arma Espiritual, Forma Verdadeira e Fantasma Nobre).
// Selada, a parte some para o jogador. Os mesmos selos estão no Painel do Mestre > Entidades > Relicários.
function SelosRelicario() {
    const { isMestre, minhaFicha, toggleSelo } = useRelicario();
    if (!isMestre) return null;
    const selos = lerSelosRelicario(minhaFicha);
    return (
        <div className="relicario-selos" role="group" aria-label="Selos do Relicário (só Mestre e Co-Mestre)">
            <span className="relicario-selos-titulo">🔓 Selos</span>
            {RELIQUIAS.map(r => (
                <span key={r.chave} className="relicario-selos-grupo">
                    {SELOS_RELICARIO.filter(selo => selo.reliquia === r.chave).map(selo => {
                        const liberado = selos[selo.id];
                        const semReliquia = !!selo.depende && !selos[selo.depende];
                        return (
                            <label key={selo.id} className={`relicario-selo${liberado ? ' relicario-selo--liberado' : ''}${semReliquia ? ' relicario-selo--sem-arma' : ''}`}
                                title={semReliquia ? `Só vale depois de liberar ${r.chave === 'fantasmaNobre' ? 'o' : 'a'} ${r.label}.` : (liberado ? 'Liberado para o jogador.' : 'Selado: o jogador não tem.')}>
                                <input type="checkbox" checked={liberado} onChange={() => toggleSelo(selo.id)}
                                    aria-label={selo.depende ? `${selo.label} ${r.chave === 'fantasmaNobre' ? 'do Fantasma Nobre' : 'da Arma Espiritual'}` : undefined} />
                                <span aria-hidden="true">{selo.icon}</span> {selo.label}
                                <span className="relicario-selo-estado">{liberado ? 'liberado' : 'selado'}</span>
                            </label>
                        );
                    })}
                </span>
            ))}
        </div>
    );
}

// 📖 Aviso fixo nos Capítulos 1-4: deixa claro o escopo (só Arma Espiritual/Fantasma Nobre, não
// armas comuns) e, pra quem não é Mestre/Co-Mestre, que esta seção é somente consulta.
function AvisoArmaEspiritual({ isMestre, reliquia }) {
    return (
        <div style={{ marginBottom: '20px', padding: '10px 15px', border: '1px dashed currentColor', borderRadius: '6px', background: 'rgba(0,0,0,0.03)', fontSize: '0.85em', opacity: 0.85, textAlign: 'center', lineHeight: '1.6' }}>
            📖 Exclusivo {reliquia === 'fantasmaNobre' ? <>do <strong>Fantasma Nobre</strong></> : <>da <strong>Arma Espiritual</strong></>} desta entidade — armas comuns vão em <strong>Arsenal & Suprimentos</strong>.
            {!isMestre && <><br />🔒 Somente o Mestre e Co-Mestres podem editar esta seção; jogadores podem apenas consultar.</>}
        </div>
    );
}

function ConteudoDinamico() {
    const { abaAtual, isMestre, reliquia } = useRelicario();
    // O Fantasma Nobre usa as mesmas páginas da Arma Espiritual (capítulos fn-*), cada uma lendo a relíquia da parte.
    const base = abaAtual.replace(/^fn-/, '');

    let pagina = null;
    if (base === 'altar') pagina = <PaginaAltar key={reliquia} />;
    else if (base === 'passivas') pagina = <PaginaPassivas key={reliquia} />;
    else if (base === 'formas') pagina = <PaginaFormas key={reliquia} />;
    else if (base === 'verdadeiras') pagina = <PaginaFormasVerdadeiras key={reliquia} />;
    else if (abaAtual === 'arsenal') pagina = <PaginaArsenal />;
    else if (abaAtual === 'suprimentos') pagina = <PaginaSuprimentos />;
    else return null;

    return (
        <>
            {CAPITULOS_ARMA_ESPIRITUAL.includes(abaAtual) && <AvisoArmaEspiritual isMestre={isMestre} reliquia={reliquia} />}
            {pagina}
        </>
    );
}