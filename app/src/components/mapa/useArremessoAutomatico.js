// ==========================================
// 💨 Quem executa os arremessos automáticos: o app do Mestre, em qualquer aba. Com Mestre e Co-Mestre conectados, o criador
// da mesa vai primeiro; cada pedido é reivindicado no servidor, então só um executa.
// ==========================================
import { useEffect, useRef } from 'react';
import useStore from '../../stores/useStore';
import { reivindicarEmpurrao } from '../../services/firebase-sync';
import { processarPedido } from '../../services/arremesso';
import { gravarNoCenario } from '../../services/empurrao';
import { arremessoAutomaticoLigado } from '../../core/arremessoAutomatico';

export const ESPERA_CRIADOR_MS = 1200; // o dano do golpe chega antes do impacto
export const ESPERA_CO_MESTRE_MS = 5000;
export const VALIDADE_PEDIDO_MS = 10 * 60 * 1000; // mais velho que isso (Mestre estava fora) fica para o Mestre decidir

export default function useArremessoAutomatico() {
    const isMestre = useStore(s => s.isMestre);
    const meuNome = useStore(s => s.meuNome);
    const userLogado = useStore(s => s.userLogado); // mesaCriador é o nome de LOGIN, não o do personagem
    const mesaCriador = useStore(s => s.mesaCriador);
    const cenario = useStore(s => s.cenario);
    const agendados = useRef(new Map());

    useEffect(() => {
        if (!isMestre || !meuNome || !arremessoAutomaticoLigado(cenario)) return;
        let fila = 0;
        Object.values(cenario?.empurroes || {}).forEach((p) => {
            if (!p?.id || !p.auto || p.manual || p.executor || agendados.current.has(p.id)) return;
            if (Math.abs(Date.now() - (Number(p.criadoEm) || 0)) > VALIDADE_PEDIDO_MS) return;
            const espera = (userLogado === mesaCriador ? ESPERA_CRIADOR_MS : ESPERA_CO_MESTRE_MS) + 300 * fila++;
            agendados.current.set(p.id, setTimeout(async () => {
                const st = useStore.getState();
                const atual = st.cenario?.empurroes?.[p.id];
                if (!st.isMestre || !atual || atual.executor || atual.manual || !arremessoAutomaticoLigado(st.cenario)) { agendados.current.delete(p.id); return; }
                const ficou = await reivindicarEmpurrao(p.id, st.meuNome);
                // Falha ao gravar: o pedido aparece no Mapa para o Mestre, em vez de sumir.
                if (ficou === null) gravarNoCenario({ [`empurroes/${p.id}/manual`]: true });
                if (!ficou) return;
                try { processarPedido(atual); } catch (e) { console.warn('Arremesso automático falhou', e); }
            }, espera));
        });
    }, [isMestre, meuNome, userLogado, mesaCriador, cenario]);

    useEffect(() => {
        const mapa = agendados.current;
        return () => { mapa.forEach(clearTimeout); mapa.clear(); };
    }, []);
}
