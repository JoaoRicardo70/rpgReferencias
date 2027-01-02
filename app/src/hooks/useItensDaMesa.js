import { useEffect, useMemo, useState } from 'react';
import useStore from '../stores/useStore';
import { escutarItens } from '../services/itensMesa';

const VAZIO = { catalogo: {}, ocultos: {}, pedidos: {}, trocas: {}, taxas: {} };

// 🎒 O nó mesas/<mesa>/itens ao vivo (catálogo do Mestre, pedidos, trocas e taxas): { mesa, carregado, erro }.
export default function useItensDaMesa() {
    const mesaId = useStore(s => s.mesaId);
    const [estado, setEstado] = useState({ mesa: VAZIO, carregado: false, erro: '' });
    useEffect(() => {
        setEstado({ mesa: VAZIO, carregado: false, erro: '' });
        return escutarItens(
            mesa => setEstado({ mesa, carregado: true, erro: '' }),
            () => setEstado(e => ({ ...e, erro: 'Não consegui ler os itens da mesa (sem conexão ou o servidor recusou).' })),
        );
    }, [mesaId]);
    return useMemo(() => estado, [estado]);
}
