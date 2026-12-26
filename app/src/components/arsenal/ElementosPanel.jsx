import React from 'react';
import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import ForcaPainel from '../forca/ForcaPainel';
import ElementosDominioBarra from './ElementosDominioBarra';
import EnsinamentosRecebidos from '../shared/EnsinamentosRecebidos';
import { ElementosNavegacaoLivro, ElementosGrimorio, ElementosFormRecolhivel, ElementosMagiaLista, ElementosImportadorIA } from './ElementosSubComponents';

// O importador de técnicas elementais não faz sentido no Capítulo da Força.
function ImportadorForaDaForca() {
    const ctx = useElementosForm();
    return ctx && ctx.abaAtual === 'forca' ? null : <ElementosImportadorIA />;
}

// O Capítulo da Força (14) tem a página própria; os outros mostram os elementos, o Domínio do elemento escolhido, o formulário e as magias.
function ConteudoDoCapitulo() {
    const ctx = useElementosForm();
    if (ctx && ctx.abaAtual === 'forca') return <ForcaPainel modo="completo" />;
    return (
        <>
            <ElementosGrimorio />
            <ElementosDominioBarra />
            <ElementosFormRecolhivel />
            <ElementosMagiaLista />
        </>
    );
}

export default function ElementosPanel({ className, children }) {
    const hasChildren = React.Children.count(children) > 0
    return (
        <ElementosFormProvider>
            <div className={['elementos-panel', className].filter(Boolean).join(' ')} style={{ display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
                {hasChildren ? children : (
                    <>
                        <EnsinamentosRecebidos tipo="tecnica" />
                        <ImportadorForaDaForca />
                        {/* 🔥 A NAVEGAÇÃO DE PÁGINAS ENTROU AQUI! 🔥 */}
                        <ElementosNavegacaoLivro />
                        <ConteudoDoCapitulo />
                    </>
                )}
            </div>
        </ElementosFormProvider>
    );
}