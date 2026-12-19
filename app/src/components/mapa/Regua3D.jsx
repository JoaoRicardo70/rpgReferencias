import React from 'react';
import { Html, Line } from '@react-three/drei';
import { metrosEmCasas } from '../../core/relevo3D';
import { textoDaRegua } from '../../core/regua3D';

// 📏 A régua desenhada no tabuleiro 3D: uma linha tracejada de um ponto ao outro (na altura de cada um), as "pernas"
// até o chão quando um deles está no ar, um anel no fim e a etiqueta com a medida (core/regua3D.js faz a conta).
// Verde dentro do alcance, vermelha fora, ciano quando não há alcance para comparar. Só visual e sem clique.

const ALTURA_DA_LINHA = 0.06; // casas: um pouco acima do chão, para não sumir dentro dele
const nenhumRaio = () => null;

function corDaMedida(medida) {
    if (medida?.dentro === true) return '#39ff88';
    if (medida?.dentro === false) return '#ff4d6a';
    return '#00e5ff';
}

const noMundo = (p, escala) => [p.x + 0.5, metrosEmCasas(p.z, escala) + ALTURA_DA_LINHA, p.y + 0.5];

export default function Regua3D({ origem, destino, medida, escala, fixa = false }) {
    if (!origem || !destino || !medida) return null;
    const a = noMundo(origem, escala);
    const b = noMundo(destino, escala);
    const cor = corDaMedida(medida);
    const meio = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 0.6, (a[2] + b[2]) / 2];
    return (
        <group raycast={nenhumRaio}>
            <Line points={[a, b]} color={cor} lineWidth={3} dashed dashSize={0.35} gapSize={0.18} depthTest={false} renderOrder={10} raycast={nenhumRaio} />
            {a[1] > ALTURA_DA_LINHA + 0.01 && <Line points={[[a[0], ALTURA_DA_LINHA, a[2]], a]} color={cor} lineWidth={1} transparent opacity={0.6} depthTest={false} renderOrder={10} raycast={nenhumRaio} />}
            {b[1] > ALTURA_DA_LINHA + 0.01 && <Line points={[[b[0], ALTURA_DA_LINHA, b[2]], b]} color={cor} lineWidth={1} transparent opacity={0.6} depthTest={false} renderOrder={10} raycast={nenhumRaio} />}
            <mesh position={[a[0], ALTURA_DA_LINHA, a[2]]} rotation={[-Math.PI / 2, 0, 0]} raycast={nenhumRaio}>
                <ringGeometry args={[0.18, 0.26, 24]} />
                <meshBasicMaterial color={cor} transparent opacity={0.85} depthWrite={false} />
            </mesh>
            <mesh position={[b[0], ALTURA_DA_LINHA, b[2]]} rotation={[-Math.PI / 2, 0, 0]} raycast={nenhumRaio}>
                <ringGeometry args={[0.3, fixa ? 0.46 : 0.4, 32]} />
                <meshBasicMaterial color={cor} transparent opacity={0.9} depthWrite={false} />
            </mesh>
            <Html position={meio} center zIndexRange={[20, 0]} className="regua3d-etiqueta">
                <div className={`regua3d-rotulo${medida.dentro === true ? ' dentro' : medida.dentro === false ? ' fora' : ''}`}>
                    📏 {textoDaRegua(medida, destino.nome)}{fixa ? ' 📌' : ''}
                </div>
            </Html>
        </group>
    );
}
