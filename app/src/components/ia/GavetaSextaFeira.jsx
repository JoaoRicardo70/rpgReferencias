import React, { useEffect, useRef } from 'react';
import useStore from '../../stores/useStore';
import { AIFormProvider } from './AIFormContext';
import { DialogosSextaProvider } from './DialogosSexta';
import { AIChat } from './AISubComponents';

// ✨ A Sexta-Feira numa gaveta lateral, aberta de qualquer aba: a MESMA conversa da aba Oráculo (mesmo histórico, a ficha de
// quem pergunta como contexto, o que é só do Mestre continua só do Mestre). Carregada sob demanda (App.jsx).
// Nunca fica montada junto com a aba Oráculo: as duas teriam cópias da conversa e uma gravaria por cima da outra.
// Fechar só ESCONDE a gaveta (App.jsx a mantém montada): uma resposta ainda chegando e a gravação da conversa (com espera)
// terminam normalmente.
export default function GavetaSextaFeira({ aberta = true }) {
    const setAberta = useStore(s => s.setSextaGavetaAberta);
    const fecharRef = useRef(null);

    // Ao abrir, o foco entra na gaveta; ao fechar, volta para o botão que a abre.
    useEffect(() => {
        if (aberta && fecharRef.current) fecharRef.current.focus();
    }, [aberta]);
    const fechar = () => {
        setAberta(false);
        // 📱 No celular o botão flutuante fica escondido: o foco volta para o botão da Sexta na barra de baixo.
        const botao = typeof document !== 'undefined' ? (document.querySelector('body.tela-celular .barra-celular-btn.sexta') || document.querySelector('.sexta-gaveta-botao')) : null;
        if (botao) botao.focus();
    };

    // Esc fecha (se nada mais já tratou a tecla, como o menu de menções do campo de texto).
    useEffect(() => {
        if (!aberta) return undefined;
        const aoTecla = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            // Uma janela da Sexta aberta (confirmação, pergunta) fecha sozinha com o Esc: a gaveta fica.
            if (document.querySelector('.sexta-modal-fundo')) return;
            e.preventDefault();
            fechar();
        };
        document.addEventListener('keydown', aoTecla);
        return () => document.removeEventListener('keydown', aoTecla);
    }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps

    // As janelas e avisos da Sexta ficam FORA da gaveta: uma resposta que termina com a gaveta fechada ainda aparece.
    return (
        <DialogosSextaProvider>
        <aside id="sexta-gaveta" className="sexta-gaveta" role="dialog" aria-labelledby="sexta-gaveta-titulo" hidden={!aberta}>
            <div className="sexta-gaveta-topo">
                <strong id="sexta-gaveta-titulo">✨ Sexta-Feira</strong>
                <button ref={fecharRef} type="button" className="sexta-gaveta-fechar" onClick={fechar} aria-label="Fechar a Sexta-Feira">✕</button>
            </div>
            <div className="sexta-gaveta-corpo">
                <AIFormProvider local="gaveta">
                    <AIChat />
                </AIFormProvider>
            </div>
        </aside>
        </DialogosSextaProvider>
    );
}
