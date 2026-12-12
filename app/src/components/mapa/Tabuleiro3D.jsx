import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid, Html } from '@react-three/drei';
import { TextureLoader as THREE_TextureLoader, SRGBColorSpace, CanvasTexture, Object3D } from 'three';
import Relevo3D from './Relevo3D';
import CeuGradiente from './CeuGradiente';
import { relevoDaCena, metrosPorCasa, metrosEmCasas, casaDoPonto, COR_ARREDORES, COR_CHAO_SEM_IMAGEM } from '../../core/relevo3D';
import { ambienteDaCena, limitesDaCamera, limitarAlvo } from '../../core/arredores3D';
import { fundoGeradoDaCena, chaveDoFundo } from '../../core/cenariosGerados';
import { canvasDosArredoresGerados, canvasDosArredoresDaImagem, ladoDosArredores } from './cenarioArredores';

// 🌄 Paisagem em volta das casas: o terreno do cenário continua para fora (ou a imagem do Mestre, borrada), e mais longe
// um chão na cor do horizonte, que some na névoa. Não é clicável: fora das casas não há jogo.
function Paisagem({ cena, mapSize, mapTexture, ambiente, escuro }) {
    const centro = mapSize / 2;
    const fundo = fundoGeradoDaCena(cena);
    const chave = fundo ? chaveDoFundo(fundo) : '';
    const [textura, setTextura] = useState(null);
    // Desenhada logo depois de abrir (não trava o botão do 3D); só refaz quando o fundo, a imagem ou o céu mudam.
    useEffect(() => {
        if (escuro) { setTextura(null); return undefined; }
        let criada = null;
        const tarefa = setTimeout(() => {
            const canvas = chave ? canvasDosArredoresGerados(fundo, mapSize, ambiente.horizonte) : canvasDosArredoresDaImagem(mapTexture?.image, mapSize, ambiente.horizonte);
            if (!canvas) { setTextura(null); return; }
            criada = new CanvasTexture(canvas);
            criada.colorSpace = SRGBColorSpace;
            criada.anisotropy = 8;
            setTextura(criada);
        }, 0);
        return () => { clearTimeout(tarefa); if (criada) criada.dispose(); };
    }, [chave, mapSize, mapTexture, escuro, ambiente.horizonte]); // eslint-disable-line react-hooks/exhaustive-deps

    const lado = ladoDosArredores(mapSize);
    return (
        <>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro, -0.03, centro]} receiveShadow>
                <planeGeometry args={[lado, lado]} />
                {/* key: a textura chega depois; um material novo é compilado já com ela (o antigo não "vê" o map novo). */}
                {textura ? <meshStandardMaterial key={textura.uuid} map={textura} roughness={0.95} /> : <meshStandardMaterial key="sem-textura" color={COR_ARREDORES} roughness={0.95} />}
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro, -0.06, centro]}>
                <planeGeometry args={[mapSize * 24, mapSize * 24]} />
                {/* Mesmo material (e mesma luz) da paisagem: onde ela se dissolve no horizonte, as duas cores batem. */}
                <meshStandardMaterial color={ambiente.horizonte} roughness={0.95} />
            </mesh>
        </>
    );
}

// ☀️ Sol com sombras: a caixa de sombra cobre o tabuleiro inteiro (e um pouco em volta), mirando o centro.
function LuzDoSol({ mapSize, ambiente }) {
    const centro = mapSize / 2;
    const alvo = useMemo(() => {
        const o = new Object3D();
        o.position.set(centro, 0, centro);
        return o;
    }, [centro]);
    const meia = mapSize * 0.85;
    return (
        <>
            <primitive object={alvo} />
            <directionalLight
                position={[centro + mapSize * 0.6, mapSize * 1.4, centro + mapSize * 0.35]}
                target={alvo}
                color={ambiente.sol}
                intensity={ambiente.forcaSol}
                castShadow
                shadow-mapSize={[2048, 2048]}
                shadow-bias={-0.0004}
                shadow-normalBias={0.02}
                shadow-camera-left={-meia}
                shadow-camera-right={meia}
                shadow-camera-top={meia}
                shadow-camera-bottom={-meia}
                shadow-camera-near={1}
                shadow-camera-far={mapSize * 5}
            />
            <hemisphereLight args={[ambiente.luzCeu, ambiente.luzChao, ambiente.forcaAmbiente]} />
        </>
    );
}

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
    const ambiente = ambienteDaCena(cena, escuro);
    const camera = limitesDaCamera(mapSize);
    // 🕶️ Cego não percebe o relevo (no 2D ele também não vê o cenário nem os escombros).
    const relevo = useMemo(() => (escuro ? [] : relevoDaCena(cena, mapSize)), [cena, mapSize, escuro]);

    const handleChaoClick = useCallback((e) => {
        e.stopPropagation();
        const casa = casaDoPonto(e.point.x, e.point.z, mapSize);
        if (casa) moverJogador(casa.x, casa.y);
    }, [mapSize, moverJogador]);

    // A câmera pode girar e arrastar, mas o ponto para onde olha não sai de cima do tabuleiro.
    const prenderCamera = useCallback((e) => {
        const controles = e?.target;
        if (!controles?.target) return;
        const [x, y, z] = limitarAlvo(controles.target.x, controles.target.y, controles.target.z, mapSize);
        controles.target.set(x, y, z);
    }, [mapSize]);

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
        <Canvas shadows camera={{ position: [centro, mapSize * 1.1, mapSize * 1.4], fov: 50, far: 1200 }}>
            {/* 🕶️ Personagem Cego: sem céu, quase sem luz (ambienteDaCena devolve a escuridão). */}
            <color attach="background" args={[ambiente.horizonte]} />
            <fog attach="fog" args={[ambiente.horizonte, mapSize * 1.3, mapSize * 3.2]} />
            {!escuro && <CeuGradiente topo={ambiente.ceuTopo} horizonte={ambiente.horizonte} centro={[centro, 0, centro]} raio={Math.max(450, mapSize * 18)} />}
            <LuzDoSol mapSize={mapSize} ambiente={ambiente} />
            <OrbitControls
                makeDefault
                target={[centro, 0, centro]}
                minDistance={camera.distanciaMinima}
                maxDistance={camera.distanciaMaxima}
                maxPolarAngle={camera.anguloMaximo}
                onChange={prenderCamera}
            />

            <Paisagem cena={cena} mapSize={mapSize} mapTexture={mapTexture} ambiente={ambiente} escuro={escuro} />

            {/* O tabuleiro: a imagem da cena cobre exatamente as casas. */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centro, 0, centro]} receiveShadow onClick={handleChaoClick}>
                <planeGeometry args={[mapSize, mapSize]} />
                {mapTexture ? (
                    <meshStandardMaterial map={mapTexture} roughness={0.8} />
                ) : (
                    <meshStandardMaterial color={COR_CHAO_SEM_IMAGEM} roughness={0.8} />
                )}
            </mesh>

            <Relevo3D blocos={relevo} aoClicarCasa={moverJogador} escala={escala} />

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
                        key={tk.nome} position={[tk.x + 0.5, altura, tk.y + 0.5]} castShadow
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
