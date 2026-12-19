import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { Color, DoubleSide } from 'three';
import { EVENTO_DESTAQUE_DA_ZONA, textoDaZona } from '../../core/zonas3D';

// 🌪️ As Zonas de Efeito no tabuleiro 3D (core/zonas3D.js diz o volume, pela mesma conta das regras): o chão da zona
// pintado na cor dela com a borda tracejada (como no 2D), paredes de luz que somem para cima e pulsam devagar, e a
// etiqueta com nome, raio e turnos. A zona em destaque (o Mestre passando o mouse na lista) brilha mais. Só visual:
// nada aqui recebe clique (o clique passa para o chão).

const nenhumRaio = () => null;
const PULSO = 1.6; // radianos por segundo

// Paredes: a cor da zona, opaca embaixo e sumindo para cima; o brilho pulsa (uForca).
const VERTICE = `varying float vAltura;
void main() {
    vAltura = uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENTO = `uniform vec3 uCor;
uniform float uForca;
varying float vAltura;
void main() {
    float alfa = (1.0 - smoothstep(0.0, 1.0, vAltura)) * 0.42 * uForca;
    alfa += (1.0 - smoothstep(0.0, 0.04, vAltura)) * 0.35 * uForca; // a linha de luz no pé da parede
    gl_FragColor = vec4(uCor * (1.0 + 0.4 * uForca), alfa);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;

function Parede({ posicao, rotacaoY, largura, altura, uniforms }) {
    return (
        <mesh position={posicao} rotation={[0, rotacaoY, 0]} raycast={nenhumRaio} renderOrder={5}>
            <planeGeometry args={[largura, altura]} />
            <shaderMaterial vertexShader={VERTICE} fragmentShader={FRAGMENTO} uniforms={uniforms} transparent depthWrite={false} side={DoubleSide} />
        </mesh>
    );
}

const Zona3D = React.memo(function Zona3D({ zona, destaque }) {
    const { x0, x1, z0, z1, base, topo, centro } = zona.volume;
    const largura = x1 - x0; const fundo = z1 - z0;
    // Paredes até no máximo 4 casas: uma zona grande alta inteira taparia a vista (o volume continua o das regras).
    const altura = Math.max(0.6, Math.min(topo - base, 4));
    const meioY = base + altura / 2;
    const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
    const uniforms = useMemo(() => ({ uCor: { value: new Color(zona.cor) }, uForca: { value: 1 } }), [zona.cor]);
    const fase = useRef(null);
    if (fase.current === null) fase.current = Math.random() * Math.PI * 2;
    const destaqueRef = useRef(destaque);
    destaqueRef.current = destaque;
    useFrame((_, delta) => {
        fase.current += Math.min(delta, 0.1) * PULSO;
        const pulso = 0.8 + 0.2 * Math.sin(fase.current);
        uniforms.uForca.value = destaqueRef.current ? 1.6 + 0.4 * Math.sin(fase.current * 2.5) : pulso;
    });
    const chao = base + 0.03;
    const borda = useMemo(() => [[x0, chao, z0], [x1, chao, z0], [x1, chao, z1], [x0, chao, z1], [x0, chao, z0]], [x0, x1, z0, z1, chao]);
    return (
        <group>
            <mesh position={[cx, chao, cz]} rotation={[-Math.PI / 2, 0, 0]} raycast={nenhumRaio} renderOrder={4}>
                <planeGeometry args={[largura, fundo]} />
                <meshBasicMaterial color={zona.cor} transparent opacity={destaque ? 0.3 : 0.16} depthWrite={false} />
            </mesh>
            <Line points={borda} color={zona.cor} lineWidth={destaque ? 4 : 2.5} dashed dashSize={0.5} gapSize={0.25} raycast={nenhumRaio} />
            <Parede posicao={[cx, meioY, z0]} rotacaoY={0} largura={largura} altura={altura} uniforms={uniforms} />
            <Parede posicao={[cx, meioY, z1]} rotacaoY={0} largura={largura} altura={altura} uniforms={uniforms} />
            <Parede posicao={[x0, meioY, cz]} rotacaoY={Math.PI / 2} largura={fundo} altura={altura} uniforms={uniforms} />
            <Parede posicao={[x1, meioY, cz]} rotacaoY={Math.PI / 2} largura={fundo} altura={altura} uniforms={uniforms} />
            <Html position={[centro[0], base + altura + 0.3, centro[2]]} center zIndexRange={[15, 0]} className="zona3d-etiqueta-caixa">
                <div className={`zona3d-etiqueta${destaque ? ' destaque' : ''}`} style={{ borderColor: zona.cor }}>
                    🌪️ {textoDaZona(zona)}
                </div>
            </Html>
        </group>
    );
});

// `zonas`: a lista de core/zonas3D.js (zonasParaO3D) desta cena.
export default function Zonas3D({ zonas }) {
    const [destaque, setDestaque] = useState(null);
    useEffect(() => {
        const aoDestacar = (e) => setDestaque(e?.detail?.id ?? null);
        window.addEventListener(EVENTO_DESTAQUE_DA_ZONA, aoDestacar);
        return () => window.removeEventListener(EVENTO_DESTAQUE_DA_ZONA, aoDestacar);
    }, []);
    if (!Array.isArray(zonas) || zonas.length === 0) return null;
    return zonas.map(z => <Zona3D key={z.id} zona={z} destaque={destaque !== null && String(destaque) === String(z.id)} />);
}
