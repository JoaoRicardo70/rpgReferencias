import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid, Html, Sky } from '@react-three/drei';
import { TextureLoader as THREE_TextureLoader, SRGBColorSpace } from 'three';
import Relevo3D from './Relevo3D';
import { relevoDaCena, metrosPorCasa, metrosEmCasas, casaDoPonto, COR_ARREDORES, COR_CHAO_SEM_IMAGEM } from '../../core/relevo3D';

// 🏔️ O relevo é o MESMO do mapa 2D: as alturas das casas que as regras usam (obstáculos do cenário + marcas do Mestre),
// na escala da cena. A casa (x, y) ocupa [x, x+1] × [y, y+1] no chão; a imagem da cena cobre exatamente as casas, como no 2D.
export default function Tabuleiro3D({ mapSize, tokens, moverJogador, mapUrl, inspecionarToken, escuro = false, cena = null }) {
    const [mapTexture, setMapTexture] = useState(null);
    const [statusMundo, setStatusMundo] = useState('pronto');

    useEffect(() => {
        if (!mapUrl) {
            setMapTexture(null);
            setStatusMundo('pronto');
            return;
        }

        // Carga atrasada não pode repor o chão que já foi tirado (ex.: o personagem ficou Cego no meio).
        let cancelado = false;
        setStatusMundo('carregando');
        const loader = new THREE_TextureLoader();
        // Permite carregar imagens do Discord/Imgur sem bloqueios de segurança (CORS)
        loader.setCrossOrigin('anonymous');

        loader.load(
            mapUrl,
            (texture) => {
                if (cancelado) return;
                texture.anisotropy = 16;
                texture.colorSpace = SRGBColorSpace; // cores iguais às do 2D (sem ficar "lavado")
                setMapTexture(texture);
                setStatusMundo('pronto');
            },
            undefined,
            () => {
                if (cancelado) return;
                console.warn("Imagem não encontrada ou link inválido. A usar o chão padrão.");
                setMapTexture(null);
                setStatusMundo('pronto');
            }
        );
        return () => { cancelado = true; };
    }, [mapUrl]);

    const escala = metrosPorCasa(cena);
    const centro = mapSize / 2;
    // 🕶️ Cego não percebe o relevo (no 2D ele também não vê o cenário nem os escombros).
    const relevo = useMemo(() => (escuro ? [] : relevoDaCena(cena, mapSize)), [cena, mapSize, escuro]);

    const handleChaoClick = useCallback((e) => {
        e.stopPropagation();
        const casa = casaDoPonto(e.point.x, e.point.z, mapSize);
        if (casa) moverJogador(casa.x, casa.y);
    }, [mapSize, moverJogador]);

    if (statusMundo === 'carregando') {
        return (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a0a', border: '2px solid #0088ff' }}>
                <h2 style={{ color: '#00ffcc', textShadow: '0 0 10px #0088ff', animation: 'pulse 1.5s infinite' }}>
                    ⏳ A conjurar o mundo...
                </h2>
            </div>
        );
    }

    return (
        <Canvas camera={{ position: [centro, mapSize * 1.1, mapSize * 1.4], fov: 50, far: 2000 }}>
            {/* 🕶️ Personagem Cego: sem céu, quase sem luz. */}
            {escuro && <color attach="background" args={['#000000']} />}
            <fog attach="fog" args={[escuro ? '#000000' : '#1a1a24', mapSize * 1.5, mapSize * 4]} />
            {!escuro && <Sky distance={450000} sunPosition={[0, -0.5, 0]} inclination={0} azimuth={0.25} />}
            <ambientLight intensity={escuro ? 0.25 : 0.55} />
            <directionalLight position={[centro + 10, 30, centro + 5]} intensity={escuro ? 0.3 : 1.4} />
            <OrbitControls makeDefault target={[centro, 0, centro]} maxPolarAngle={Math.PI / 2 - 0.02} />

            {/* Arredores: só um chão escuro em volta do tabuleiro. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro, -0.05, centro]}>
                <planeGeometry args={[mapSize * 20, mapSize * 20]} />
                <meshStandardMaterial color={COR_ARREDORES} roughness={0.9} />
            </mesh>

            {/* O tabuleiro: a imagem da cena cobre exatamente as casas. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro, 0, centro]} onClick={handleChaoClick}>
                <planeGeometry args={[mapSize, mapSize]} />
                {mapTexture ? (
                    <meshStandardMaterial map={mapTexture} roughness={0.8} />
                ) : (
                    <meshStandardMaterial color={COR_CHAO_SEM_IMAGEM} roughness={0.8} />
                )}
            </mesh>

            <Relevo3D blocos={relevo} aoClicarCasa={moverJogador} />

            <Grid
                args={[mapSize, mapSize]}
                position={[centro, 0.01, centro]}
                cellSize={1}
                cellThickness={1}
                cellColor="#00ffcc"
                sectionSize={5}
                sectionThickness={1.5}
                sectionColor="#0088ff"
                fadeDistance={mapSize * 3}
            />

            {tokens.map((tk) => {
                // Altitude em metros (a mesma do 2D) convertida para casas, para ficar na proporção do relevo.
                const altura = 0.5 + metrosEmCasas(tk.z, escala);

                return (
                    <mesh
                        key={tk.nome} position={[tk.x + 0.5, altura, tk.y + 0.5]}
                        onClick={(e) => { if (inspecionarToken) { e.stopPropagation(); inspecionarToken(tk.nome); } }}
                    >
                        <cylinderGeometry args={[0.4, 0.4, 1, 32]} />
                        <meshStandardMaterial color={tk.cor} opacity={0.9} transparent />
                        <Html position={[0, 1, 0]} center style={{ pointerEvents: 'none' }}>
                            <div style={{
                                background: 'rgba(0,0,0,0.8)', padding: '2px 6px', borderRadius: '4px',
                                color: '#fff', fontSize: '12px', fontWeight: 'bold', border: `1px solid ${tk.cor}`,
                                textShadow: '0 0 5px #000'
                            }}>
                                {tk.vulto ? '?' : `${tk.nome} ${tk.z > 0 ? `☁️ ${tk.z}m` : ''}`}
                            </div>
                        </Html>
                    </mesh>
                );
            })}
        </Canvas>
    );
}
