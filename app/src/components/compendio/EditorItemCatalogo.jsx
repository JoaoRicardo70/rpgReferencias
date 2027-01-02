import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import VersaoItemCampos from './VersaoItemCampos';
import { GRUPOS_ITENS, ESTILOS_ITENS, LIMITES_ITENS, tipoDoGrupo, grupoDoItem, limparParaCatalogo, novoIdItem, normalizarEntrada, raridadesDaEntrada } from '../../core/catalogoItens';
import { RARIDADES_PADRAO, ROTULO_RARIDADE, chaveDaRaridade, dadoAoTrocarRaridade, dadoPadrao } from '../../core/danoRaridade';
import { listaDoInventario } from '../../core/mochilaItens';

// ✏️ Criar ou editar um item do Catálogo (só Mestre/Co-Mestre). Cada raridade é uma versão com números próprios.
const novaVersao = (raridade, modelo) => {
    const base = limparParaCatalogo(modelo || {});
    const d = dadoPadrao(raridade);
    return { efeitos: [], efeitosPassivos: [], alcance: 1, armaTipo: 'espada', dadosQtd: d.qtd, dadosFaces: d.faces, ...base, ...(base.dadosQtd ? (() => { const n = dadoAoTrocarRaridade({ qtd: base.dadosQtd, faces: base.dadosFaces, nova: raridade }); return { dadosQtd: n.qtd, dadosFaces: n.faces }; })() : {}), raridade };
};
const emBranco = () => ({ id: novoIdItem(), nome: '', grupo: 'armaduras', estilos: [], desc: '', peso: '', versoes: { comum: novaVersao('comum') } });

export default function EditorItemCatalogo({ inicial = null, aoSalvar, aoCancelar }) {
    const inventario = useStore(s => s.minhaFicha && s.minhaFicha.inventario);
    const [form, setForm] = useState(() => (inicial ? JSON.parse(JSON.stringify(inicial)) : emBranco()));
    const [aberta, setAberta] = useState(() => raridadesDaEntrada(form)[0] || 'comum');
    const [aviso, setAviso] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const tipo = tipoDoGrupo(form.grupo);
    // Editar um item do fim da lista traz o formulário (que fica no topo) para a tela.
    const caixa = useRef(null);
    useEffect(() => { if (inicial && caixa.current && typeof caixa.current.scrollIntoView === 'function') caixa.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [inicial]);
    const meus = useMemo(() => listaDoInventario(inventario).filter(i => String(i.nome || '').trim()), [inventario]);
    const mudar = parte => setForm(f => ({ ...f, ...parte }));

    const alternarRaridade = (r) => {
        setForm((f) => {
            const versoes = { ...f.versoes };
            if (versoes[r]) { if (Object.keys(versoes).length === 1) return f; delete versoes[r]; } else versoes[r] = novaVersao(r, versoes[aberta] || Object.values(versoes)[0]);
            return { ...f, versoes };
        });
        setAberta(a => (form.versoes[r] && Object.keys(form.versoes).length > 1 ? (a === r ? Object.keys(form.versoes).find(x => x !== r) : a) : r));
    };
    const mudarVersao = useCallback((parte) => setForm((f) => {
        const versoes = { ...f.versoes, [aberta]: { ...f.versoes[aberta], ...parte } };
        // Tipo de arma e alcance são da peça, não da raridade: valem para todas as versões.
        ['armaTipo', 'alcance'].forEach((k) => { if (parte[k] !== undefined) Object.keys(versoes).forEach((r) => { versoes[r] = { ...versoes[r], [k]: parte[k] }; }); });
        return { ...f, versoes };
    }), [aberta]);

    const copiarDaFicha = (id) => {
        const item = meus.find(i => String(i.id) === id);
        if (!item) return;
        const raridade = chaveDaRaridade(item.raridade) || 'comum';
        setForm(f => ({ ...f, nome: item.nome, grupo: grupoDoItem(item), desc: String(item.desc || ''), peso: item.peso || '', versoes: { [raridade]: { ...limparParaCatalogo(item), raridade } } }));
        setAberta(raridade);
    };

    const salvar = async () => {
        const entrada = normalizarEntrada(form);
        if (!entrada) { setAviso('Falta o nome do item.'); return; }
        setOcupado(true);
        const r = await aoSalvar(entrada);
        setOcupado(false);
        if (r && !r.ok) setAviso(r.erro || 'Não consegui salvar.');
    };

    return (
        <div ref={caixa} className="itens-editor" role="group" aria-label={inicial ? `Editar ${inicial.nome}` : 'Novo item do catálogo'}>
            {!inicial && meus.length > 0 && (
                <label className="itens-campo itens-campo-largo">Copiar de um item da sua ficha (leva tudo o que ele faz)
                    <select className="input-neon" value="" onChange={e => copiarDaFicha(e.target.value)}>
                        <option value="">Escolher…</option>
                        {meus.map(i => <option key={i.id} value={String(i.id)}>{i.nome}</option>)}
                    </select>
                </label>
            )}
            <div className="itens-linha">
                <label className="itens-campo itens-campo-largo">Nome
                    <input className="input-neon" type="text" maxLength={LIMITES_ITENS.nome} value={form.nome} onChange={e => mudar({ nome: e.target.value })} />
                </label>
                <label className="itens-campo">Categoria
                    <select className="input-neon" value={form.grupo} onChange={e => mudar({ grupo: e.target.value })}>
                        {GRUPOS_ITENS.map(g => <option key={g.id} value={g.id}>{g.rotulo}</option>)}
                    </select>
                </label>
                <label className="itens-campo">Peso (kg)
                    <input className="input-neon" type="number" min="0" step="any" value={form.peso} onChange={e => mudar({ peso: e.target.value })} />
                </label>
            </div>
            <label className="itens-campo itens-campo-largo">Descrição
                <textarea className="input-neon" rows={2} maxLength={LIMITES_ITENS.desc} value={form.desc} onChange={e => mudar({ desc: e.target.value })} />
            </label>
            <span className="itens-rotulo">Estilos</span>
            <div className="registro-chips" role="group" aria-label="Estilos do item">
                {ESTILOS_ITENS.map(e => {
                    const tem = form.estilos.includes(e.id);
                    return <button key={e.id} type="button" aria-pressed={tem} className={`registro-chip${tem ? ' ativo' : ''}`} onClick={() => mudar({ estilos: tem ? form.estilos.filter(x => x !== e.id) : [...form.estilos, e.id] })}>{e.rotulo}</button>;
                })}
            </div>
            <span className="itens-rotulo">Raridades em que existe</span>
            <div className="registro-chips" role="group" aria-label="Raridades do item">
                {RARIDADES_PADRAO.map(r => <button key={r} type="button" aria-pressed={!!form.versoes[r]} className={`registro-chip${form.versoes[r] ? ' ativo' : ''}`} onClick={() => alternarRaridade(r)}>{ROTULO_RARIDADE[r]}</button>)}
            </div>
            {tipo !== 'mundano' && Object.keys(form.versoes).length > 1 && (
                <div className="itens-linha">
                    <label className="itens-campo">Números da versão
                        <select className="input-neon" value={aberta} onChange={e => setAberta(e.target.value)}>
                            {raridadesDaEntrada(form).map(r => <option key={r} value={r}>{ROTULO_RARIDADE[r]}</option>)}
                        </select>
                    </label>
                </div>
            )}
            <VersaoItemCampos tipo={tipo} raridade={aberta} versao={form.versoes[aberta]} onChange={mudarVersao} />
            {aviso && <p className="registro-aviso" role="alert">{aviso}</p>}
            <div className="itens-linha">
                <button type="button" className="btn-neon btn-green registro-botao" disabled={ocupado} onClick={salvar}>💾 Salvar no catálogo</button>
                <button type="button" className="registro-botao" onClick={aoCancelar}>Cancelar</button>
            </div>
        </div>
    );
}
