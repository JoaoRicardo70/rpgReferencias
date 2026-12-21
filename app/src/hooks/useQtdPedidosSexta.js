// 🔔 Quantos pedidos de criação à Sexta-Feira esperam o Mestre (o selo das barras de navegação).
// A conta usa core/sextaFeiraCriacao.js, que é grande: o módulo só é carregado para o Mestre e quando há algum pedido, para o
// carregamento inicial do app (o de todo jogador) não trazer a Sexta inteira. A conta também só é refeita quando os pedidos mudam
// (antes rodava a cada mudança do store).
import { useEffect, useMemo, useState } from 'react';
import useStore from '../stores/useStore';

let modulo = null;
let carregando = null;

export function carregarContadorDePedidos() {
    if (modulo) return Promise.resolve(modulo);
    if (!carregando) {
        carregando = import('../core/sextaFeiraCriacao')
            .then((m) => { modulo = m; return m; })
            .catch((e) => { carregando = null; throw e; });
    }
    return carregando;
}

const temPedidos = (p) => !!(p && typeof p === 'object' && Object.keys(p).length > 0);

export default function useQtdPedidosSexta() {
    const isMestre = useStore(s => s.isMestre);
    const pendentes = useStore(s => (s.isMestre ? s.sextaFeiraPendentes : null));
    const [carregado, setCarregado] = useState(() => !!modulo);
    const precisa = isMestre && temPedidos(pendentes);

    useEffect(() => {
        if (!precisa) return undefined;
        // Outro componente já carregou o módulo entre o render e este efeito: só atualiza a conta.
        if (modulo) { setCarregado(true); return undefined; }
        let vivo = true;
        carregarContadorDePedidos().then(() => { if (vivo) setCarregado(true); }).catch(() => { /* sem rede: o selo só não aparece */ });
        return () => { vivo = false; };
    }, [precisa]);

    return useMemo(() => {
        if (!precisa || !modulo) return 0;
        return modulo.ordenarPedidosPendentes(pendentes).length;
    }, [precisa, pendentes, carregado]); // eslint-disable-line react-hooks/exhaustive-deps
}
