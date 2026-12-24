import { useEffect, useMemo, useRef } from 'react';
import useStore from '../../stores/useStore';
import { useMapaForm } from './MapaFormContext';
import { pedidosVisiveis } from '../../services/escolhaDefesa';
import { notificar, fecharNotificacoes } from '../../services/notificacoes';
import { personaAtiva } from '../../core/personasIA';
import { getCombateDaCena } from '../../core/combateEstado';
import { vezQueMeToca, defesasQueMeTocam, mensagemAusente, chaveDoTurno, LEMBRETE_AUSENTE_MS, URL_VOLTEI, VIBRACAO_AUSENTE, TAG_AVISO_VEZ } from '../../core/modoAusente';

// 🚶 Modo ausente (core/modoAusente.js): com ele ligado, a Sexta-Feira avisa no aparelho quando a vez chega em você (ou num NPC,
// para o Mestre), lembra uma vez se continuar esperando, e avisa quando alguém te ataca e falta escolher a defesa.
// Mora dentro do Mapa (que fica sempre montado), porque é lá que a ordem de iniciativa é calculada. Não desenha nada.
export default function AvisosDeAusente() {
    const ctx = useMapaForm();
    const modoAusente = useStore(s => s.modoAusente);
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const feed = useStore(s => s.feedCombate);
    const escolhida = useStore(s => s.personaIAEscolhida);
    const persona = personaAtiva({ isMestre, escolhida });

    const jogadorDaVez = ctx ? ctx.jogadorDaVez : null;
    const temOrdem = !!ctx && Array.isArray(ctx.ordemIniciativa) && ctx.ordemIniciativa.length > 0;
    const emCombate = !!ctx && ctx.combateAtivo !== false && temOrdem;
    const nomeDaVez = emCombate ? vezQueMeToca({ jogadorDaVez, meuNome, nomeMovimento: ctx.nomeMovimento, isMestre, personagens }) : null;
    // Um aviso por turno: combate (quando começou) + cena + rodada + quem joga. Sem a posição na ordem: reordenar não repete o aviso.
    const iniciadoEm = ctx ? (getCombateDaCena(ctx.cenario, ctx.cenaRenderId) || {}).iniciadoEm : 0;
    const chaveDaVez = nomeDaVez ? chaveDoTurno({ iniciadoEm, cenaId: ctx.cenaRenderId, rodada: ctx.rodadaAtual, nome: nomeDaVez }) : '';

    // O texto usa o que vale na hora do aviso, sem que trocar a persona ou o nome no meio do turno cancele o lembrete.
    const dadosRef = useRef({});
    dadosRef.current = { meuNome, nome: nomeDaVez, persona };

    // A última vez já avisada. Esvazia quando a vez sai de você ou o modo desliga: o próximo turno (ou combate) avisa de novo.
    const ultimaAvisada = useRef('');
    useEffect(() => {
        if (!modoAusente || !chaveDaVez) {
            if (ultimaAvisada.current) fecharNotificacoes(TAG_AVISO_VEZ);
            ultimaAvisada.current = '';
            return;
        }
        if (ultimaAvisada.current === chaveDaVez) return;
        ultimaAvisada.current = chaveDaVez;
        const m = mensagemAusente('vez', dadosRef.current);
        notificar({ titulo: m.titulo, corpo: m.corpo, tag: TAG_AVISO_VEZ, forcar: true, url: URL_VOLTEI, vibrar: VIBRACAO_AUSENTE });
    }, [modoAusente, chaveDaVez]);

    // Lembrete: uma vez, se a vez continuar sua. Só depende do turno e do modo (reagenda depois de qualquer limpeza).
    useEffect(() => {
        if (!modoAusente || !chaveDaVez) return undefined;
        const lembrete = setTimeout(() => {
            const l = mensagemAusente('lembrete', dadosRef.current);
            notificar({ titulo: l.titulo, corpo: l.corpo, tag: TAG_AVISO_VEZ, forcar: true, url: URL_VOLTEI, vibrar: VIBRACAO_AUSENTE });
        }, LEMBRETE_AUSENTE_MS);
        return () => clearTimeout(lembrete);
    }, [modoAusente, chaveDaVez]);

    const defesas = useMemo(() => (modoAusente ? defesasQueMeTocam(pedidosVisiveis(feed), { meuNome, isMestre, personagens }) : []), [modoAusente, feed, meuNome, isMestre, personagens]);
    const defesasAvisadas = useRef(new Set());
    useEffect(() => {
        // Já se defendeu (ou voltou): o aviso sai da tela do aparelho e, se aquele ataque voltar a esperar, avisa de novo.
        const pendentes = new Set(defesas.map(d => d.id));
        defesasAvisadas.current.forEach((id) => {
            if (pendentes.has(id)) return;
            defesasAvisadas.current.delete(id);
            fecharNotificacoes(`rpg-defesa-${id}`);
        });
        defesas.forEach((d) => {
            if (defesasAvisadas.current.has(d.id)) return;
            defesasAvisadas.current.add(d.id);
            const m = mensagemAusente('defesa', { atacante: d.atacante, alvo: d.alvo, meuNome: dadosRef.current.meuNome, persona: dadosRef.current.persona });
            notificar({ titulo: m.titulo, corpo: m.corpo, tag: `rpg-defesa-${d.id}`, forcar: true, url: URL_VOLTEI, vibrar: VIBRACAO_AUSENTE });
        });
    }, [defesas]);

    return null;
}
