import { recargaDigitadaInvalida } from '../../core/recargaPoder';
import React, { useCallback, useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { ENERGIAS_CUSTO, lerCustosPorTurno } from '../../core/custoPorTurno';
import { PERIODOS_DE_USO } from '../../core/usosPoder';
import { GenjutsuCampos } from '../shared/GenjutsuEditor';
import ImportarHabilidades from './ImportarHabilidades';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';
import { itemDaHabilidade } from '../../core/migrarHabilidadesDoPoder';
import {
    normalizarHabilidade, normalizarDados, normalizarValorDano,
    TIPOS_HABILIDADE, LIMITE_NOME_HABILIDADE, LIMITE_DESCRICAO_HABILIDADE, LIMITE_EFEITO_MESA
} from '../../core/habilidadesPoder';

const VAZIA = { id: '', nome: '', descricao: '', tipo: 'acao', dados: '', custoValor: '', custoModo: 'fixo', custoEnergia: 'mana', usosMax: '', usosPor: 'descanso', recargaTurnos: '', efeitoMesa: '', semPoderLigado: false, secreta: false, genjutsu: null, ...efeitosParaFormulario({}) };

// Custos além do primeiro (vindos de importação) são mantidos: o formulário só edita o primeiro.
const doFormulario = (f, original) => {
    const extras = original && Array.isArray(original.custo) ? original.custo.slice(1) : [];
    const principal = String(f.custoValor).trim() === '' ? null : { valor: f.custoValor, modo: f.custoModo, energia: f.custoEnergia };
    return normalizarHabilidade({ ...f, custo: principal ? [principal, ...extras] : null });
};

function Formulario({ inicial, onSalvar, onCancelar }) {
    const [f, setF] = useState(inicial);
    const [erro, setErro] = useState('');
    const mudar = (campo, valor) => setF(a => ({ ...a, [campo]: valor }));
    const salvar = () => {
        if (!f.nome.trim()) { setErro('Dê um nome à Habilidade.'); return; }
        if (f.dados.trim() && !normalizarDados(f.dados)) { setErro('Dado inválido: use o formato 1d4 ou 2d6+3.'); return; }
        // Custo inválido seria descartado em silêncio e a Habilidade sairia de graça.
        const custoRuim = String(f.custoValor).trim() === '' ? '' : lerCustosPorTurno({ valor: f.custoValor, modo: f.custoModo, energia: f.custoEnergia }).aviso;
        if (custoRuim) { setErro('Custo inválido: use um número positivo (em % do máximo, até 100).'); return; }
        if (f.tipo !== 'passiva' && String(f.dano.valor).trim() && !normalizarValorDano(f.dano.valor)) { setErro('Dano inválido: use um número (300) ou dados (4d10+20).'); return; }
        if (recargaDigitadaInvalida(f.recargaTurnos)) { setErro('Recarga inválida: use um número de turnos (3) ou um dado (1d4+1).'); return; }
        onSalvar(f);
    };
    return (
        <div className="hab-form">
            <input className="input-neon hab-form-largo" aria-label="Nome da Habilidade" placeholder="Nome (ex.: Limbo)" maxLength={LIMITE_NOME_HABILIDADE} value={f.nome} onChange={e => mudar('nome', e.target.value)} />
            <textarea className="input-neon hab-form-largo" aria-label="Descrição da Habilidade" placeholder="O que ela é e como funciona" maxLength={LIMITE_DESCRICAO_HABILIDADE} value={f.descricao} onChange={e => mudar('descricao', e.target.value)} />
            <label>Como se usa
                <select className="input-neon" value={f.tipo} onChange={e => mudar('tipo', e.target.value)}>
                    {TIPOS_HABILIDADE.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                </select>
            </label>
            <label>Dado
                <input className="input-neon hab-form-curto" placeholder="1d4" value={f.dados} onChange={e => mudar('dados', e.target.value)} />
            </label>
            <label>Custo ao usar
                <input className="input-neon hab-form-curto" type="number" min="0" placeholder="0" value={f.custoValor} onChange={e => mudar('custoValor', e.target.value)} />
                <select className="input-neon" aria-label="Modo do custo" value={f.custoModo} onChange={e => mudar('custoModo', e.target.value)}><option value="fixo">fixo</option><option value="percMax">% do máx.</option></select>
                <select className="input-neon" aria-label="Energia do custo" value={f.custoEnergia} onChange={e => mudar('custoEnergia', e.target.value)}>{ENERGIAS_CUSTO.map(k => <option key={k} value={k}>{k}</option>)}</select>
            </label>
            <label>Usos
                <input className="input-neon hab-form-curto" type="number" min="0" placeholder="livre" value={f.usosMax} onChange={e => mudar('usosMax', e.target.value)} />
                <select className="input-neon" aria-label="Quando os usos voltam" value={f.usosPor} onChange={e => mudar('usosPor', e.target.value)}>{PERIODOS_DE_USO.map(p => <option key={p.id} value={p.id}>{p.rotulo}</option>)}</select>
            </label>
            <label>Recarga (turnos)
                <input className="input-neon hab-form-curto" type="text" maxLength={10} placeholder="0 ou 1d4+1" value={f.recargaTurnos} onChange={e => mudar('recargaTurnos', e.target.value)} />
            </label>
            <input className="input-neon hab-form-largo" aria-label="Efeito que o Mestre resolve" placeholder="Efeito que o app não calcula: sai no aviso de uso (com 'Não anunciar', só o Mestre vê)" maxLength={LIMITE_EFEITO_MESA} value={f.efeitoMesa} onChange={e => mudar('efeitoMesa', e.target.value)} />
            <label><input type="checkbox" checked={!!f.semPoderLigado} onChange={e => mudar('semPoderLigado', e.target.checked)} /> Pode ser usada sem ativar o Poder</label>
            <label><input type="checkbox" checked={!!f.secreta} onChange={e => mudar('secreta', e.target.checked)} /> Não anunciar no feed</label>
            <div className="hab-form-largo">
                <GenjutsuCampos
                    valor={f.genjutsu}
                    onChange={g => mudar('genjutsu', g)}
                    rotulo="🌀 Esta Habilidade é um Genjutsu"
                    nota={f.semPoderLigado ? 'A ilusão dura até ser quebrada ou o Mestre encerrar.' : 'A ilusão dura enquanto o Poder ficar ligado.'}
                />
            </div>
            {f.tipo !== 'passiva' && <EfeitosHabilidadeCampos f={f} mudar={mudar} comAnulaInvoca />}
            {erro && <p className="hab-aviso hab-form-largo" role="alert">{erro}</p>}
            <div className="hab-form-largo hab-acoes">
                <button type="button" className="btn-neon btn-green" onClick={salvar}>Salvar Habilidade</button>
                <button type="button" className="btn-neon" onClick={onCancelar}>Cancelar</button>
            </div>
        </div>
    );
}

// ⚡ Criar Habilidades que nascem deste item do Grimório. Elas viram itens próprios da lista (categoria Habilidade,
// "Uso direto em alvos", core/usoDireto.js), com a Origem neste item e, se precisarem dele ligado, o requisito
// (core/migrarHabilidadesDoPoder.js > itemDaHabilidade). As que já existem aparecem em "Derivadas" (RequisitosNoCartao).
export default function HabilidadesDoPoder({ poderId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const [importando, setImportando] = useState(false);
    const [editando, setEditando] = useState(null); // { ...formulário } ou null
    const [aviso, setAviso] = useState('');

    const poder = (ficha?.poderes || []).find(p => p && String(p.id) === String(poderId));
    // As que já nascem daqui (para o importador não repetir nomes nem passar do limite).
    const derivadas = (ficha?.poderes || []).filter(x => x && x.nasceDe && x.nasceDe.tipo === 'poder' && poder && (String(x.nasceDe.id) === String(poder.id)));

    const criar = useCallback((habilidades) => {
        if (!poder || habilidades.length === 0) return;
        const nomes = [];
        updateFicha((f) => {
            if (!Array.isArray(f.poderes)) f.poderes = [];
            const existentes = new Set(f.poderes.filter(Boolean).map(x => String(x.id)));
            habilidades.forEach((h) => {
                const item = itemDaHabilidade(h, poder);
                if (existentes.has(item.id)) return;
                existentes.add(item.id);
                f.poderes.push(item);
                nomes.push(item.nome);
            });
        });
        callSave();
        setAviso(nomes.length ? `✔ ${nomes.join(', ')}: aqui dentro de "${poder.nome}" (seção 🧩 Habilidades). Abra o cartão dela para ajustar os efeitos.` : '');
    }, [poder, updateFicha, callSave]);

    if (!poder) return null;

    const salvar = (formulario) => {
        const nova = doFormulario(formulario, null);
        if (!nova) return;
        criar([nova]);
        setEditando(null);
    };

    const gravarImportadas = (novas) => {
        criar(novas.map(h => normalizarHabilidade(h)).filter(Boolean));
        setImportando(false);
    };

    return (
        <div className="hab-poder">
            {editando ? (
                <Formulario inicial={editando} onSalvar={salvar} onCancelar={() => setEditando(null)} />
            ) : (
                <div className="hab-efeitos-linha">
                    <button type="button" className="btn-neon hab-nova" title="Cria uma Habilidade de uso direto que nasce deste item" onClick={() => { setAviso(''); setEditando({ ...VAZIA }); }}>+ Habilidade que nasce daqui</button>
                    <button type="button" className="btn-neon hab-nova" aria-expanded={importando} onClick={() => setImportando(v => !v)}>📋 Importar do texto</button>
                </div>
            )}
            {aviso && <p className="hab-aviso" role="status">{aviso}</p>}
            {importando && <ImportarHabilidades poder={poder} existentes={derivadas} onGravar={gravarImportadas} onFechar={() => setImportando(false)} />}
        </div>
    );
}
