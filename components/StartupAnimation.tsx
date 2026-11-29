
"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

export default function StartupAnimation({
  onComplete,
}: {
  onComplete?: () => void;
}) {
  const [visible, setVisible] = useState(true);
  const onCompleteRef = useRef(onComplete);

useEffect(() => {
  onCompleteRef.current = onComplete;
}, [onComplete]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const atmosphereRef = useRef<HTMLDivElement | null>(null);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const logoRef = useRef<HTMLDivElement | null>(null);
  const sweepRef = useRef<HTMLDivElement | null>(null);
  const sweepBandRef = useRef<HTMLDivElement | null>(null);
  const marketTextRef = useRef<HTMLDivElement | null>(null);
  const brandTextRef = useRef<HTMLDivElement | null>(null);
  const accentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!visible || !stageRef.current) return;

    const ctx = gsap.context(() => {
      const stage = stageRef.current;
      const atmosphere = atmosphereRef.current;
      const hud = hudRef.current;
      const logo = logoRef.current;
      const sweep = sweepRef.current;
      const sweepBand = sweepBandRef.current;

      if (!stage || !atmosphere || !hud || !logo) return;

      const rings = gsap.utils.toArray<HTMLElement>(
        ".hud-ring",
        hud
      );

      const arcs = gsap.utils.toArray<HTMLElement>(
        ".hud-arc",
        hud
      );

      const particles = gsap.utils.toArray<HTMLElement>(
        ".hud-particle",
        hud
      );

      const ticks = hud.querySelector(".hud-ticks");
      const core = hud.querySelector(".hud-core");

      gsap.set(stage, {
        opacity: 1,
      });

      gsap.set(atmosphere, {
        opacity: 0,
        scale: 0.65,
      });

      gsap.set(hud, {
        opacity: 1,
      });

      gsap.set(rings, {
        opacity: 0,
        scale: 0.65,
        rotation: -35,
      });

      gsap.set(arcs, {
        opacity: 0,
        rotation: -90,
      });

      gsap.set(ticks, {
        opacity: 0,
        rotation: -20,
      });

      /* SYMMETRICAL PARTICLE ALIGNMENT */

      gsap.set(particles, {
        opacity: 0,
        scale: 0,
        xPercent: -50,
        yPercent: -50,
      });

      gsap.set(core, {
        opacity: 0,
        scale: 0.5,
      });

      /* CINEMATIC LOGO INITIAL STATE */

      gsap.set(logo, {
        opacity: 0,
        scale: 0.97,
        transformOrigin: "50% 50%",
        filter: "drop-shadow(0 0 0px rgba(21,159,255,0))",
      });

      /* METALLIC SWEEP INITIAL STATE */

      if (sweep && sweepBand) {
        gsap.set(sweep, {
          opacity: 1,
        });

        gsap.set(sweepBand, {
          xPercent: -160,
          opacity: 0,
        });
      }

      gsap.set(
        [
          marketTextRef.current,
          brandTextRef.current,
          accentRef.current,
        ],
        {
          opacity: 0,
          y: 12,
        }
      );

      const timeline = gsap.timeline({
        defaults: {
          ease: "power3.out",
        },
        onComplete: () => {
  setVisible(false);
  onCompleteRef.current?.();
},
      });

      /* ATMOSPHERIC ENERGY FIELD */

      timeline.to(
        atmosphere,
        {
          opacity: 1,
          scale: 1,
          duration: 1.15,
          ease: "power2.out",
        },
        0
      );

      /* CENTRAL ENERGY CORE */

      timeline.to(
        core,
        {
          opacity: 0.8,
          scale: 1,
          duration: 1.1,
          ease: "power2.out",
        },
        0.25
      );

      /* CONCENTRIC HUD RINGS */

      timeline.to(
        rings,
        {
          opacity: (index) =>
            [0.42, 0.52, 0.34, 0.42][index % 4],
          scale: 1,
          rotation: 0,
          duration: 1.1,
          stagger: 0.1,
          ease: "power3.out",
        },
        0.25
      );

      /* SEGMENTED ROTATING ARCS */

      timeline.to(
        arcs,
        {
          opacity: (index) =>
            index % 2 === 0 ? 0.7 : 0.42,
          rotation: (index) =>
            index % 2 === 0 ? 95 : -105,
          duration: 1.2,
          stagger: 0.08,
          ease: "power2.out",
        },
        0.65
      );

      /* FINE RADIAL MARKINGS */

      timeline.to(
        ticks,
        {
          opacity: 0.60,
          rotation: 0,
          duration: 1,
        },
        0.75
      );

      /* SYMMETRICAL PARTICLE REVEAL */

      timeline.to(
        particles,
        {
          opacity: 0.8,
          scale: 1,
          duration: 0.55,
          stagger: {
            each: 0.075,
            from: "center",
          },
          ease: "back.out(1.8)",
        },
        1
      );

      /* CINEMATIC LOGO EMERGENCE */

      timeline.to(
        logo,
        {
          opacity: 1,
          scale: 1,
          filter:
            "drop-shadow(0 0 19px rgba(21,159,255,0.34))",
          duration: 0.9,
          ease: "power3.out",
        },
        1.05
      );

      /* SIMULTANEOUS METALLIC LIGHT SWEEP */

      if (sweep && sweepBand) {
        timeline.to(
          sweepBand,
          {
            xPercent: 460,
            opacity: 0.95,
            duration: 0.85,
            ease: "power2.inOut",
          },
          1.10
        );

        timeline.to(
          sweepBand,
          {
            opacity: 0,
            duration: 0.16,
            ease: "power2.out",
          },
          1.82
        );
      }

      /* FINAL LOGO ILLUMINATION SETTLING */

      timeline.to(
        logo,
        {
          filter:
            "drop-shadow(0 0 12px rgba(21,159,255,0.24))",
          duration: 0.35,
          ease: "sine.out",
        },
        1.95
      );

      /* MARKET IGNITION */

      timeline.to(
        marketTextRef.current,
        {
          opacity: 1,
          y: 0,
          duration: 0.48,
          ease: "power3.out",
        },
        2.05
      );

      /* TRADEWING WORDMARK */

      timeline.to(
        brandTextRef.current,
        {
          opacity: 1,
          y: 0,
          duration: 0.5,
          ease: "power3.out",
        },
        2.35
      );

      timeline.to(
        accentRef.current,
        {
          opacity: 1,
          y: 0,
          duration: 0.45,
          ease: "power2.out",
        },
        2.55
      );

      /* CONTINUOUS HUD MOVEMENT */

      gsap.to(rings[0], {
        rotation: 360,
        duration: 24,
        repeat: -1,
        ease: "none",
      });

      gsap.to(rings[1], {
        rotation: -360,
        duration: 32,
        repeat: -1,
        ease: "none",
      });

      gsap.to(arcs[0], {
        rotation: "+=360",
        duration: 12,
        repeat: -1,
        ease: "none",
      });

      gsap.to(arcs[1], {
        rotation: "-=360",
        duration: 18,
        repeat: -1,
        ease: "none",
      });

      gsap.to(core, {
        opacity: 0.55,
        scale: 1.08,
        duration: 2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      gsap.to(atmosphere, {
        scale: 1.07,
        opacity: 0.85,
        duration: 3,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      /* SMOOTH TRANSITION TO DASHBOARD */

      timeline.to(
        stage,
        {
          opacity: 0,
          duration: 0.58,
          ease: "power2.inOut",
        },
        3.35
      );
    }, stageRef);

    return () => {
      ctx.revert();
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      ref={stageRef}
      className="startup-stage"
      aria-hidden="true"
    >
      <div className="startup-content">

        {/* ATMOSPHERIC BACKGROUND */}

        <div
          ref={atmosphereRef}
          className="startup-atmosphere"
        />

        {/* FUTURISTIC HUD SYSTEM */}

        <div
          ref={hudRef}
          className="startup-hud"
        >
          <div className="hud-core" />

          <div className="hud-ring hud-ring-outer" />
          <div className="hud-ring hud-ring-middle" />
          <div className="hud-ring hud-ring-inner" />
          <div className="hud-ring hud-ring-fine" />

          <div className="hud-ticks" />

          <div className="hud-arc hud-arc-one" />
          <div className="hud-arc hud-arc-two" />
          <div className="hud-arc hud-arc-three" />

          {/* EIGHT EQUALLY SPACED PARTICLES */}

          <div
            className="hud-particle"
            style={{ left: "50%", top: "4%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "82.5%", top: "17.5%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "96%", top: "50%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "82.5%", top: "82.5%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "50%", top: "96%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "17.5%", top: "82.5%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "4%", top: "50%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "17.5%", top: "17.5%" }}
          />

          <div className="hud-scan-line" />
        </div>

        {/* ORIGINAL TRADEWING LOGO */}

        <div className="startup-logo-wrap">
          <div
            ref={logoRef}
            className="startup-logo"
          >
            <Image
              src="/vector-logo.png"
              alt="TradeWing Logo"
              width={1536}
              height={1024}
              quality={100}
              priority
              sizes="(max-width: 640px) 84vw, 520px"
              className="startup-logo-image"
            />

            <div
              ref={sweepRef}
              className="startup-logo-sweep"
            >
              <div
                ref={sweepBandRef}
                className="startup-logo-sweep-band"
              />
            </div>
          </div>
        </div>

        {/* INTRO TYPOGRAPHY */}

        <div className="startup-text">
          <div
            ref={marketTextRef}
            className="startup-text-market"
          >
            MARKET IGNITION
          </div>

          <div
            ref={brandTextRef}
            className="startup-text-brand"
          >
            TRADE<span className="startup-wordmark-accent">WING</span>
          </div>

          <div
            ref={accentRef}
            className="startup-text-accent"
          />
        </div>
      </div>
    </div>
  );
}
