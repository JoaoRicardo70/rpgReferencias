import React, { useState, useEffect, useCallback, useContext, useRef } from 'react';
import { VoiceContext } from '../../hooks/VoiceContext';
import {
    CHAVE_MIC, CHAVE_FONE, lerDispositivoPreferido, salvarDispositivoPreferido, acharDispositivo, podeEscolherSaida, rotuloDoDispositivo,
} from '../../core/dispositivosAudio';

const temMidia = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === 'function';

async function listarAparelhos() {
    if (!temMidia()) return { entradas: [], saidas: [] };
    try {
        const d = await navigator.mediaDevices.enumerateDevices();
        return { entradas: d.filter(x => x.kind === 'audioinput'), saidas: d.filter(x => x.kind === 'audiooutput') };
    } catch (e) { return { entradas: [], saidas: [] }; }
}

const nomeDoAparelho = (d, i, tipo) => d.label || `${tipo} ${i + 1}`;

// 🎧 Microfone e fone da chamada: a escolha fica salva neste aparelho (core/dispositivosAudio.js) e vale já se a
// chamada estiver aberta. Sem permissão do microfone o navegador esconde os nomes: o botão pede a permissão.
export default function SecaoDispositivosAudio() {
    const voz = useContext(VoiceContext);
    const naChamada = !!(voz && voz.meuStream);
    const [entradas, setEntradas] = useState([]);
    const [saidas, setSaidas] = useState([]);
    const [micSalvo, setMicSalvo] = useState(() => lerDispositivoPreferido(CHAVE_MIC));
    const [foneSalvo, setFoneSalvo] = useState(() => lerDispositivoPreferido(CHAVE_FONE));
    const [aviso, setAviso] = useState('');
    const testeRef = useRef(null);

    const atualizar = useCallback(async () => {
        const { entradas: e, saidas: s } = await listarAparelhos();
        setEntradas(e);
        setSaidas(s);
    }, []);

    useEffect(() => {
        atualizar();
        if (!temMidia() || typeof navigator.mediaDevices.addEventListener !== 'function') return undefined;
        navigator.mediaDevices.addEventListener('devicechange', atualizar);
        return () => navigator.mediaDevices.removeEventListener('devicechange', atualizar);
    }, [atualizar]);

    // Para o tom de teste se sair da tela no meio.
    useEffect(() => () => { if (testeRef.current) testeRef.current(); }, []);

    const listaMics = naChamada && voz.mics && voz.mics.length ? voz.mics : entradas;
    const listaFones = naChamada && voz.speakers && voz.speakers.length ? voz.speakers : saidas;
    const semNomes = listaMics.length > 0 && listaMics.every(d => !d.label);

    const liberar = useCallback(async () => {
        if (!temMidia() || typeof navigator.mediaDevices.getUserMedia !== 'function') { setAviso('Este navegador não dá acesso ao microfone.'); return; }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            stream.getTracks().forEach(t => t.stop());
            setAviso('');
            await atualizar();
        } catch (e) { setAviso('O navegador bloqueou o microfone. Libere no cadeado ao lado do endereço do site e tente de novo.'); }
    }, [atualizar]);

    const escolherMic = useCallback((deviceId) => {
        const label = rotuloDoDispositivo(listaMics, deviceId);
        if (naChamada && typeof voz.trocarMicrofone === 'function') voz.trocarMicrofone(deviceId);
        else salvarDispositivoPreferido(CHAVE_MIC, deviceId ? { deviceId, label } : null);
        setMicSalvo(lerDispositivoPreferido(CHAVE_MIC));
    }, [listaMics, naChamada, voz]);

    const escolherFone = useCallback((deviceId) => {
        const label = rotuloDoDispositivo(listaFones, deviceId);
        if (naChamada && typeof voz.trocarSpeaker === 'function') voz.trocarSpeaker(deviceId);
        else salvarDispositivoPreferido(CHAVE_FONE, deviceId ? { deviceId, label } : null);
        setFoneSalvo(lerDispositivoPreferido(CHAVE_FONE));
    }, [listaFones, naChamada, voz]);

    // 'default' é o "Padrão do sistema" do Chrome: mostra como a primeira opção.
    const semPadrao = (id) => (id && id !== 'default' ? id : '');
    const micAtual = semPadrao(naChamada ? voz.selectedMic : acharDispositivo(listaMics, micSalvo));
    const foneAtual = semPadrao(naChamada ? voz.selectedSpeaker : acharDispositivo(listaFones, foneSalvo));
    // Sem permissão o navegador devolve aparelhos sem id/nome: aí não dá para dizer que o salvo sumiu.
    const listaReal = (l) => l.some(d => d && (d.label || (d.deviceId && d.deviceId !== 'default')));
    const micForaDoAr = !!micSalvo && listaReal(listaMics) && !acharDispositivo(listaMics, micSalvo);
    const foneForaDoAr = !!foneSalvo && listaReal(listaFones) && !acharDispositivo(listaFones, foneSalvo);
    const saidaLivre = podeEscolherSaida();

    // Tom curto pelo fone escolhido, para conferir se é o certo.
    const testarFone = useCallback(async () => {
        if (testeRef.current) testeRef.current();
        const Ctx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
        if (!Ctx) { setAviso('Este navegador não consegue tocar o teste.'); return; }
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();
        ganho.gain.value = 0.15;
        osc.frequency.value = 660;
        const destino = ctx.createMediaStreamDestination();
        osc.connect(ganho).connect(destino);
        const audio = new Audio();
        audio.srcObject = destino.stream;
        let timer = null;
        let parado = false;
        const parar = () => {
            parado = true;
            clearTimeout(timer);
            try { osc.stop(); } catch (e) { /* já parado */ }
            try { audio.pause(); } catch (e) { /* sem áudio */ }
            ctx.close().catch(() => {});
            if (testeRef.current === parar) testeRef.current = null;
        };
        testeRef.current = parar;
        try {
            if (foneAtual && saidaLivre) await audio.setSinkId(foneAtual);
            if (parado) return;
            osc.start();
            await audio.play();
            if (parado) return;
            setAviso('');
            timer = setTimeout(parar, 700);
        } catch (e) { if (!parado) { parar(); setAviso('Não deu para tocar o teste neste fone.'); } }
    }, [foneAtual, saidaLivre]);

    return (
        <div className="def-box config-secao">
            <h3 className="config-titulo">🎧 Microfone e fone</h3>
            <p className="config-dica">A escolha fica salva neste aparelho e a chamada já entra com ela.{naChamada ? ' Você está na chamada: a troca vale na hora.' : ''}</p>
            {(semNomes || listaMics.length === 0) && (
                <div className="config-linha-botao">
                    <button type="button" className="btn-neon config-botao" onClick={liberar}>🔍 Mostrar meus aparelhos</button>
                    <span className="config-dica">O navegador só mostra os nomes depois de liberar o microfone.</span>
                </div>
            )}
            <label className="config-linha">
                <span className="config-rotulo">🎙️ Microfone</span>
                <select className="input-neon config-select-aparelho" value={micAtual} onChange={e => escolherMic(e.target.value)} aria-label="Microfone da chamada">
                    <option value="">Padrão do sistema</option>
                    {listaMics.filter(d => d.deviceId && d.deviceId !== 'default').map((d, i) => <option key={d.deviceId} value={d.deviceId}>{nomeDoAparelho(d, i, 'Microfone')}</option>)}
                </select>
            </label>
            {micForaDoAr && <p className="config-aviso">O microfone salvo ({micSalvo.label || 'escolhido antes'}) não está ligado agora: a chamada usa o padrão até ele voltar. <button type="button" className="btn-neon config-botao" onClick={() => escolherMic('')}>Usar o padrão</button></p>}
            <div className="config-linha-botao">
                <label className="config-linha">
                    <span className="config-rotulo">🎧 Fone / saída</span>
                    <select className="input-neon config-select-aparelho" value={foneAtual} disabled={!saidaLivre} onChange={e => escolherFone(e.target.value)} aria-label="Fone da chamada">
                        <option value="">Padrão do sistema</option>
                        {listaFones.filter(d => d.deviceId && d.deviceId !== 'default').map((d, i) => <option key={d.deviceId} value={d.deviceId}>{nomeDoAparelho(d, i, 'Saída')}</option>)}
                    </select>
                </label>
                <button type="button" className="btn-neon config-botao" onClick={testarFone}>🔔 Testar</button>
            </div>
            {!saidaLivre && <p className="config-dica">Este navegador não deixa escolher a saída: o som sai pelo padrão do sistema (use o Chrome ou o Edge para escolher).</p>}
            {foneForaDoAr && <p className="config-aviso">O fone salvo ({foneSalvo.label || 'escolhido antes'}) não está ligado agora: o som sai pelo padrão até ele voltar. <button type="button" className="btn-neon config-botao" onClick={() => escolherFone('')}>Usar o padrão</button></p>}
            {aviso && <p className="config-aviso" role="status">{aviso}</p>}
        </div>
    );
}
