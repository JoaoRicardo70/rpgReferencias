import React, { useCallback, useEffect, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { fotoParaAvisos, avisosNovos, textoFaladoDoAviso, avisosFalados, definirAvisosFalados, DURACAO_AVISO, MAX_AVISOS, CARENCIA_AVISOS } from '../../core/avisosSexta';
import { configurarFalaSexta } from '../../core/vozSexta';
import { fracaoVolumeSexta, fracaoVelocidadeSexta } from '../../core/configuracoes';

// 🔊 Fala o aviso com a voz da Sexta-Feira (Web Speech). Não corta uma fala em andamento: entra na fila.
function falarAviso(texto) {
    try {
        if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') return;
        const falado = textoFaladoDoAviso(texto);
        if (!falado) return;
        const fala = new window.SpeechSynthesisUtterance(falado);
        configurarFalaSexta(fala, window.speechSynthesis.getVoices?.() || [], fracaoVolumeSexta(), fracaoVelocidadeSexta());
        window.speechSynthesis.speak(fala);
    } catch (e) { /* sem voz */ }
}

// 🔔 Avisos da Sexta-Feira no canto do tabuleiro 3D (core/avisosSexta.js): Vida baixa, sua vez, você é o próximo.
// Não bloqueia nada (sem foco, sem teclas); cada aviso some sozinho. O 🔊 liga a voz (só neste computador).
export default function AvisosSexta3D() {
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const resumoTurno = useStore(s => s.resumoTurnoMapa);
    const isMestre = useStore(s => s.isMestre);
    const isMestreRef = useRef(isMestre);
    isMestreRef.current = isMestre;
    const [avisos, setAvisos] = useState([]);
    const [falados, setFalados] = useState(avisosFalados);
    const fotoAnterior = useRef(null);
    const montadoEm = useRef(Date.now());
    const faladosRef = useRef(falados);
    const timers = useRef(new Map());

    useEffect(() => { faladosRef.current = falados; }, [falados]);

    const tirar = useCallback((id) => {
        setAvisos(lista => lista.filter(a => a.id !== id));
        const t = timers.current.get(id);
        if (t) { clearTimeout(t); timers.current.delete(id); }
    }, []);

    useEffect(() => {
        const agora = fotoParaAvisos({ minhaFicha, meuNome, resumoTurno });
        // Nos primeiros instantes a ficha ainda troca de cópia (local → Firebase): só guarda a foto, sem avisar.
        const novos = Date.now() - montadoEm.current < CARENCIA_AVISOS ? [] : avisosNovos(fotoAnterior.current, agora, { isMestre: !!isMestreRef.current });
        fotoAnterior.current = agora;
        if (!novos.length) return;
        // "Você é o próximo" perde o sentido quando chega a sua vez (ou o turno anda de novo).
        const turnoAndou = novos.some(a => a.tipo === 'vez' || a.tipo === 'proximo');
        setAvisos(lista => [...lista.filter(a => !(turnoAndou && (a.tipo === 'vez' || a.tipo === 'proximo'))), ...novos].slice(-MAX_AVISOS));
        novos.forEach((a) => {
            timers.current.set(a.id, setTimeout(() => tirar(a.id), DURACAO_AVISO));
            if (faladosRef.current) falarAviso(a.texto);
        });
    }, [minhaFicha, meuNome, resumoTurno, tirar]);

    // Ao sair do 3D, nenhum aviso fica com timer pendurado.
    useEffect(() => {
        const mapa = timers.current;
        return () => { mapa.forEach(t => clearTimeout(t)); mapa.clear(); };
    }, []);

    const alternarVoz = useCallback((e) => {
        const novo = !faladosRef.current;
        definirAvisosFalados(novo);
        setFalados(novo);
        if (e && e.detail > 0) e.currentTarget.blur();
    }, []);

    return (
        <div className="avisos-sexta3d">
            {/* A região "status" fica sempre presente, para o leitor de tela anunciar o que entrar nela. */}
            <div className="avisos-sexta3d-lista" role="status" aria-live="polite">
                {avisos.map(a => (
                    <div key={a.id} className={`avisos-sexta3d-item nivel-${a.nivel}`}>
                        <span className="avisos-sexta3d-quem" aria-hidden="true">Sexta-Feira</span>
                        <span className="avisos-sexta3d-texto">{a.texto}</span>
                        <button type="button" className="avisos-sexta3d-fechar" aria-label="Fechar aviso" onClick={() => tirar(a.id)}>✕</button>
                    </div>
                ))}
            </div>
            <button
                type="button"
                className={`avisos-sexta3d-voz${falados ? ' ativo' : ''}`}
                aria-pressed={falados}
                title={falados ? 'A Sexta-Feira fala os avisos. Clique para só mostrar.' : 'Clique para a Sexta-Feira também falar os avisos (só neste computador).'}
                onClick={alternarVoz}
            >
                {falados ? '🔊' : '🔈'}
            </button>
        </div>
    );
}
