import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { DoubleSide } from 'three';
import { metrosEmCasas } from '../../core/relevo3D';
import { DURACAO_DO_PING, pingsAtivos, registrarChegadas } from '../../core/ping3D';

// 📍 Os "Olhem aqui" no tabuleiro 3D (core/ping3D.js): uma coluna de luz que cai do céu na casa marcada, ondas
// que se abrem no chão e a etiqueta com o nome de quem marcou. Some sozinho em DURACAO_DO_PING. Só visual, sem clique.

const nenhumRaio = () => null;
const ALTURA_DA_COLUNA = 14; // casas
const COR_PADRAO = '#ffcc00'; // quem não tem cor de jogador (three.js não lê classes CSS)

function Ping({ ping, cor, escala }) {
    const grupo = useRef(null);
    const coluna = useRef(null);
    const onda1 = useRef(null); const onda2 = useRef(null);
    const ondas = useMemo(() => [onda1, onda2], []);
    const alt = metrosEmCasas(ping.z, escala);
    useFrame(() => {
        const idade = Date.now() - ping.chegouEm;
        const f = Math.min(1, Math.max(0, idade / DURACAO_DO_PING));
        if (grupo.current) grupo.current.visible = f < 1;
        // Entra caindo rápido (0,25 s) e apaga no último terço.
        const queda = Math.min(1, idade / 250);
        const apagar = f < 0.66 ? 1 : 1 - (f - 0.66) / 0.34;
        if (coluna.current) {
            coluna.current.scale.y = queda;
            coluna.current.position.y = alt + (ALTURA_DA_COLUNA * queda) / 2;
            coluna.current.material.opacity = 0.45 * apagar;
        }
        ondas.forEach((o, i) => {
            if (!o.current) return;
            const t = ((idade / 1000) * 0.9 + i * 0.5) % 1;
            const s = 0.4 + t * 2.2;
            o.current.scale.set(s, s, s);
            o.current.material.opacity = (1 - t) * 0.8 * apagar;
        });
    });
    return (
        <group ref={grupo} position={[ping.x + 0.5, 0, ping.y + 0.5]}>
            <mesh ref={coluna} position={[0, alt + ALTURA_DA_COLUNA / 2, 0]} raycast={nenhumRaio} renderOrder={6}>
                <cylinderGeometry args={[0.18, 0.32, ALTURA_DA_COLUNA, 16, 1, true]} />
                <meshBasicMaterial color={cor} transparent opacity={0.45} depthWrite={false} side={DoubleSide} />
            </mesh>
            {ondas.map((o, i) => (
                <mesh key={i} ref={o} position={[0, alt + 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={nenhumRaio} renderOrder={6}>
                    <ringGeometry args={[0.36, 0.46, 40]} />
                    <meshBasicMaterial color={cor} transparent opacity={0.8} depthWrite={false} />
                </mesh>
            ))}
            <Html position={[0, alt + 2.2, 0]} center zIndexRange={[25, 0]} className="ping3d-etiqueta-caixa">
                <div className="ping3d-etiqueta" style={{ borderColor: cor }}>📍 {ping.autor}: olhem aqui!</div>
            </Html>
        </group>
    );
}

// `pings`: cenario.pings (um por pessoa). `corDe(nome)`: a cor de cada um. Cada ping conta a partir de quando chegou.
export default function Pings3D({ pings, cenaId, escala, corDe }) {
    const chegadas = useRef(null); // null = ainda não viu nada: o que já existir ao abrir não é mostrado
    const [, setTique] = useState(0);
    // Chegadas antes do desenho (useMemo): o ping que acabou de chegar já aparece neste mesmo desenho.
    chegadas.current = useMemo(() => registrarChegadas(chegadas.current, pings), [pings]);
    const ativos = pingsAtivos(pings, chegadas.current, cenaId);
    const proximoFim = ativos.length ? Math.max(0, Math.min(...ativos.map(p => DURACAO_DO_PING - p.idade))) : null;
    // Um novo desenho quando o primeiro deles some (para tirá-lo de cena).
    useEffect(() => {
        if (proximoFim === null) return undefined;
        const t = setTimeout(() => setTique(n => n + 1), proximoFim + 50);
        return () => clearTimeout(t);
    }, [proximoFim, ativos.length]);
    return ativos.map(p => <Ping key={p.id} ping={p} cor={(corDe && corDe(p.autor)) || COR_PADRAO} escala={escala} />);
}
