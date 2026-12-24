import React, { useContext, useEffect, useState } from 'react';
import { VoiceContext } from '../../hooks/VoiceContext';
import { PlayerDeAudioRemoto } from '../mapa/MapaVoz';
import { assinarVolumesVoz, idDeVoz, lerVolumeVoz } from '../../core/volumesVoz';
import { assinarConfig, fracaoVolumeVozes } from '../../core/configuracoes';
import useStore from '../../stores/useStore';
import { avisoDeVoz, vozSilenciada } from '../../core/vozSentidos';
import { naCallNesteAparelho } from '../../core/chats';
import { idDesteAparelho } from '../../services/aparelho';

function PlayerDeUmJogador({ nome, stream, voz }) {
    // Surdo pelo estado do personagem: só o Mestre na call continua audível.
    const ehMestreNaCall = useStore(s => !!(s.cenario && s.cenario.tavernaMestres && s.cenario.tavernaMestres[nome]));
    const surdo = vozSilenciada(voz, ehMestreNaCall);
    const sinkId = voz.selectedSpeaker;
    const [volume, setVolume] = useState(() => lerVolumeVoz(nome));
    // Volume geral das vozes (Configurações): multiplica o volume de cada jogador.
    const [geral, setGeral] = useState(() => fracaoVolumeVozes());
    useEffect(() => assinarConfig(c => setGeral(fracaoVolumeVozes(c))), []);
    useEffect(() => {
        setVolume(lerVolumeVoz(nome));
        return assinarVolumesVoz((n, v) => { if (n === nome) setVolume(v); });
    }, [nome]);
    return <PlayerDeAudioRemoto stream={stream} volume={volume * geral} surdo={surdo} sinkId={sinkId} />;
}

// Toca a voz de todos na Sala da Party em qualquer aba do app (antes só tocava dentro do Mapa).
export default function AudioVozGlobal({ tavernaAtivos }) {
    const voz = useContext(VoiceContext);
    const meuNome = useStore(s => s.meuNome);
    const tavernaAparelhos = useStore(s => (s.cenario ? s.cenario.tavernaAparelhos : undefined));
    if (!voz || !Array.isArray(voz.conexoes)) return null;
    const nomes = Array.isArray(tavernaAtivos) ? tavernaAtivos : [];
    // Avisos de Mudo/Surdo só no aparelho que está na call.
    const avisos = naCallNesteAparelho({ tavernaAtivos: nomes, tavernaAparelhos }, meuNome, idDesteAparelho()) ? avisoDeVoz(voz) : [];
    return (
        <>
            {avisos.length > 0 && (
                <div className="aviso-voz-sentidos" role="status">{avisos.map(a => <span key={a}>{a}</span>)}</div>
            )}
            {voz.conexoes.filter(c => c && c.stream).map(c => {
                const nome = nomes.find(n => idDeVoz(n) === c.id) || c.id.replace(/^anime-rpg-/, '');
                return <PlayerDeUmJogador key={c.id} nome={nome} stream={c.stream} voz={voz} />;
            })}
        </>
    );
}
