import { useCallback, useRef, useState } from 'react';
import useStore from '../stores/useStore';

// 🎒 Botão que grava no Catálogo, na Forja ou numa troca: [retorno, fazer, setRetorno]. Um clique por vez. Erro e aviso saem também
// nos avisos do app: o cartão pode sumir no meio (o pedido sai da lista enquanto é resolvido) e a mensagem não pode ir junto.
export default function useAcaoDeItem() {
    const [retorno, setRetorno] = useState('');
    const trava = useRef(false);
    const fazer = useCallback(async (acao, sucesso = '', depois) => {
        if (trava.current) return;
        trava.current = true;
        setRetorno('');
        try {
            const r = await acao();
            const importante = r.ok ? r.aviso : (r.erro || 'Não consegui concluir.');
            setRetorno(importante || sucesso);
            if (importante) { const { adicionarAviso } = useStore.getState(); if (typeof adicionarAviso === 'function') adicionarAviso(importante, 'alerta'); }
            if (r.ok && depois) depois();
        } finally { trava.current = false; }
    }, []);
    return [retorno, fazer, setRetorno];
}
