import React, { useState } from 'react';
import { salvarModelo, removerModelo, definirLiberacao } from '../../services/registro-sync';
import {
    montarModelo, modeloComNome, motivoNaoViraModelo, itemEmBranco, CATEGORIAS_DE_MODELO,
    LIMITE_NOME_MODELO, LIMITE_DESCRICAO_MODELO,
} from '../../core/modelosCapacidade';
import { infoCategoriaPoder } from '../../core/categoriasPoder';

// 📐 Controles de modelos genéricos do Grimório Supremo (só Mestre/Co-Mestre).
const FALHA = 'Não consegui gravar (sem conexão ou o servidor recusou).';

// Cria um modelo em branco, sem dono.
export function NovoModelo({ modelos }) {
    const [aberto, setAberto] = useState(false);
    const [nome, setNome] = useState('');
    const [categoria, setCategoria] = useState('habilidade');
    const [descricao, setDescricao] = useState('');
    const [aviso, setAviso] = useState('');

    const criar = async () => {
        const m = montarModelo({ item: itemEmBranco({ nome, categoria, descricao }), tipo: 'poder', modelos });
        if (!m.ok) { setAviso(m.erro); return; }
        if (!(await salvarModelo(m.modelo))) { setAviso(FALHA); return; }
        setNome('');
        setDescricao('');
        setAviso(`✔ Modelo "${m.modelo.item.nome}" criado.`);
    };

    return (
        <div className="modelo-novo">
            <button type="button" className="registro-botao" aria-expanded={aberto} onClick={() => setAberto(v => !v)}>{aberto ? 'Fechar' : '📐 Criar modelo genérico'}</button>
            {aberto && (
                <div className="modelo-form">
                    <input className="input-neon" aria-label="Nome do modelo" placeholder="Nome" maxLength={LIMITE_NOME_MODELO} value={nome} onChange={e => setNome(e.target.value)} />
                    <select className="input-neon" aria-label="Categoria do modelo" value={categoria} onChange={e => setCategoria(e.target.value)}>
                        {CATEGORIAS_DE_MODELO.map(c => <option key={c} value={c}>{infoCategoriaPoder(c).singular}</option>)}
                    </select>
                    <textarea className="input-neon" aria-label="Descrição do modelo" placeholder="Descrição da versão comum" maxLength={LIMITE_DESCRICAO_MODELO} value={descricao} onChange={e => setDescricao(e.target.value)} />
                    <button type="button" className="btn-neon btn-green registro-botao" disabled={!nome.trim()} onClick={criar}>Criar</button>
                    <p className="modelo-dica">Para montar efeitos e Formas: dê o modelo a um personagem, ajuste no Grimório dele e use "Atualizar modelo" na cópia.</p>
                </div>
            )}
            {aviso && <p className="conceder-resultado" role="status">{aviso}</p>}
        </div>
    );
}

// Numa capacidade de uma ficha: cria o modelo a partir dela (ou substitui o de mesmo nome, com confirmação).
export function TornarGenerica({ cap, modelos }) {
    const [confirmando, setConfirmando] = useState(false);
    const [aviso, setAviso] = useState('');
    if (motivoNaoViraModelo(cap.item, cap.tipo)) return null;
    const existente = modeloComNome(modelos, cap.tipo, cap.nome);

    const gravar = async () => {
        setConfirmando(false);
        const m = montarModelo({ item: cap.item, tipo: cap.tipo, modelos, anterior: existente });
        if (!m.ok) { setAviso(m.erro); return; }
        if (!(await salvarModelo(m.modelo))) { setAviso(FALHA); return; }
        setAviso(existente ? '✔ Modelo atualizado.' : '✔ Modelo criado.');
    };

    return (
        <>
            <button type="button" className="registro-botao" onClick={() => (existente ? setConfirmando(true) : gravar())}>{existente ? '📐 Atualizar modelo' : '📐 Tornar genérica'}</button>
            {confirmando && existente && (
                <div className="conceder-confirmar" role="alertdialog" aria-label="Confirmar atualização do modelo">
                    <p>O modelo "{existente.item.nome}" passa a ser igual à versão de {cap.dono}. As cópias já entregues não mudam.</p>
                    <button type="button" className="btn-neon btn-green registro-botao" onClick={gravar}>Substituir</button>
                    <button type="button" className="registro-botao" onClick={() => setConfirmando(false)}>Cancelar</button>
                </div>
            )}
            {aviso && <span className="conceder-resultado" role="status">{aviso}</span>}
        </>
    );
}

// Num modelo: editar nome/descrição ou apagar.
export function AcoesModelo({ cap, modelos }) {
    const [modo, setModo] = useState('');
    const [nome, setNome] = useState(cap.nome);
    const [descricao, setDescricao] = useState('');
    const [aviso, setAviso] = useState('');

    const editar = () => {
        setAviso('');
        setNome(cap.item.nome);
        setDescricao(String(cap.item.descricao || ''));
        setModo(m => (m === 'editar' ? '' : 'editar'));
    };
    const salvar = async () => {
        const m = montarModelo({ item: { ...cap.item, nome, descricao }, tipo: cap.tipo, modelos, anterior: cap.modelo });
        if (!m.ok) { setAviso(m.erro); return; }
        if (!(await salvarModelo(m.modelo))) { setAviso(FALHA); return; }
        setModo('');
    };
    const apagar = async () => {
        setModo('');
        if (!(await removerModelo(cap.modelo.id))) { setAviso(FALHA); return; }
        definirLiberacao(cap.chave, null);
    };

    return (
        <>
            <button type="button" className="registro-botao" aria-expanded={modo === 'editar'} onClick={editar}>✏️ Editar</button>
            <button type="button" className="registro-botao" onClick={() => setModo('apagar')}>🗑️ Apagar</button>
            {modo === 'editar' && (
                <div className="modelo-form">
                    <input className="input-neon" aria-label="Novo nome do modelo" maxLength={LIMITE_NOME_MODELO} value={nome} onChange={e => setNome(e.target.value)} />
                    <textarea className="input-neon" aria-label="Nova descrição do modelo" maxLength={LIMITE_DESCRICAO_MODELO} value={descricao} onChange={e => setDescricao(e.target.value)} />
                    <button type="button" className="btn-neon btn-green registro-botao" disabled={!nome.trim()} onClick={salvar}>Salvar</button>
                </div>
            )}
            {modo === 'apagar' && (
                <div className="conceder-confirmar" role="alertdialog" aria-label="Confirmar exclusão do modelo">
                    <p>Apagar o modelo "{cap.nome}"? As cópias já entregues continuam nas fichas.</p>
                    <button type="button" className="btn-neon btn-red registro-botao" onClick={apagar}>Apagar</button>
                    <button type="button" className="registro-botao" onClick={() => setModo('')}>Cancelar</button>
                </div>
            )}
            {aviso && <span className="conceder-resultado" role="status">{aviso}</span>}
        </>
    );
}
