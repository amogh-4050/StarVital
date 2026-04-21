# Artemis II Digital Twin: Project Contribution & Workload Distribution

This document outlines the division of labor for the StarVital mission dashboard project. The development was led by the Technical Lead, with support from the team for secondary UI elements and quality assurance.

## Core Development (Technical Lead / [USER])
The majority of the technical stack and complex logic was developed by the lead engineer:
- **Physiological Engine Integration**: Developed the Python-based digital twin logic that interfaces with BioGears CSV data, including Monte Carlo risk modeling and signal filtering.
- **3D Cockpit Environment**: Implemented the immersive 3D spacecraft environment using React Three Fiber, including the diegetic monitor layering and camera parallax systems.
- **WebSocket Protocol**: Designed the high-performance batch-streaming protocol to ensure smooth real-time telemetry updates.
- **Comparative Analysis**: Developed the "Mission Portfolio" and "Strategic Planning" modules, enabling clinical comparison between Baseline and Mitigated mission paths.
- **Performance Optimization**: Implemented data downsampling and batch processing to maintain UI stability under 100x simulation speeds.

## UI/UX Support (Team Member 1)
Support provided for secondary interface components:
- **Baseline Styling**: Assisted with the layout of the top mission progress timeline.
- **Component Theming**: Helped apply consistent glassmorphism styles across the secondary data cards.
- **Static Assets**: Curated icon selections for the vitals monitoring panels.

## Quality Assurance & Research (Team Member 2)
Focus on validation and mission constants:
- **Data Validation**: Conducted surface-level testing of the CSV parsing logic across the 7 mission phases.
- **Research**: Compiled reference documentation for the NASA HERA radiation dose rates used in the simulation.
- **Testing**: Assisted with verifying button click interactions within the 3D scene overlays.
