import { useEffect, useState } from 'react';
import { TEMA_PADRAO } from '../core/temasApp';

// Classe `theme-*` que está no <body> agora.
export function temaDoBody(body) {
    const alvo = body || (typeof document !== 'undefined' ? document.body : null);
    if (!alvo) return TEMA_PADRAO;
    return Array.from(alvo.classList).find(c => c.startsWith('theme-')) || TEMA_PADRAO;
}

// 🎨 Estilo visual ativo, acompanhando as trocas (Perfil > Aparência, Lobby): quem aplica o estilo só mexe na classe do
// <body>, então observar a classe mantém todo componente em dia sem precisar passar o estilo pelo store.
export default function useTemaAtivo() {
    const [tema, setTema] = useState(() => temaDoBody());
    useEffect(() => {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
        const observador = new MutationObserver(() => setTema(temaDoBody()));
        observador.observe(document.body, { attributes: true, attributeFilter: ['class'] });
        setTema(temaDoBody());
        return () => observador.disconnect();
    }, []);
    return tema;
}
