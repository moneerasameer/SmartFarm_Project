/**
 * Guided presentation content.
 *
 * Every item is written for an engineering defence: what happens, how it works,
 * why it matters, the underlying concept, the formula, the live values and a
 * short presenter-notes summary. Values are functions of the presentation
 * context so the panel always shows the numbers of the guided telemetry frame.
 */

const fmt = (value, digits = 1, suffix = '') => (
  Number.isFinite(value) ? `${value.toFixed(digits)}${suffix}` : '—'
);

const recordedTag = (ctx) => (ctx.measured ? 'MEASURED' : 'RECORDED');
const modelTag = () => 'MATLAB MODEL OUTPUT';
const simulatedTag = () => 'SIMULATED';

export const PRESENTATION_STAGES = [
  {
    number: 1,
    id: 'sensing',
    title: 'Soil Moisture Sensing',
    shortTitle: 'Soil sensing',
    target: (ctx) => `sensor${ctx.zoneId}`,
    connection: { type: 'path', from: 'sensor', to: 'node' },
    what: 'A capacitive soil probe measures the water content of the root zone and reports it as a percentage of volumetric water content for the current telemetry frame.',
    how: 'The probe capacitance depends on the dielectric permittivity of the surrounding soil. The ESP32 ADC converts the probe voltage into a raw count, which is calibrated against the dry-air and water-saturated references and mapped to 0–100 %.',
    why: 'Irrigation must follow the actual water available to the plants, not a fixed timetable. A calibrated soil measurement is the primary input of the whole control loop.',
    concept: 'Dielectric sensing · sensor calibration · periodic sampling',
    formula: {
      label: 'Two-point calibration',
      code: 'θ [%] = 100 × (raw − raw_dry) / (raw_wet − raw_dry)\nSampling period = 60 s per frame (dataset assumption)',
    },
    values: [
      { label: 'Frame / sample', get: (ctx) => `#${ctx.sample}`, tag: recordedTag },
      { label: 'Soil moisture', get: (ctx) => fmt(ctx.frame.soil, 1, ' %'), tag: recordedTag },
      { label: 'Air temperature', get: (ctx) => fmt(ctx.frame.temperature, 1, ' °C'), tag: recordedTag },
      { label: 'Air humidity', get: (ctx) => fmt(ctx.frame.humidity, 1, ' %RH'), tag: recordedTag },
      { label: 'Field / node', get: (ctx) => `Field ${ctx.zoneId}`, tag: simulatedTag },
    ],
    dataTags: ['RECORDED', 'SIMULATED'],
    notes:
      'The capacitive probe measures soil moisture from the change in electrical capacitance with water content. ' +
      'The raw reading is converted to a percentage after a two-point calibration: dry soil and saturated soil. ' +
      'This value is the primary input of the irrigation system, since it reflects the water actually available to the root. ' +
      'The reading here comes from a recorded/simulated dataset and is a live measurement only when MEASURED is active.',
  },
  {
    number: 2,
    id: 'esp32',
    title: 'ESP32 Data Acquisition and Processing',
    shortTitle: 'ESP32 processing',
    target: (ctx) => `node${ctx.zoneId}`,
    connection: { type: 'path', from: 'node', to: 'tx' },
    what: 'The ESP32 samples the soil probe and the air sensor, converts the raw values into engineering units, validates them and builds the telemetry payload that will be transmitted.',
    how: 'The ADC and the DHT22 driver fill a compact structure (sequence number, soil, temperature, humidity). A CRC protects the payload; the frame is then handed to the LoRa transceiver over SPI.',
    why: 'Local processing reduces radio airtime and bandwidth, rejects impossible values at the source and guarantees that every frame carries a sequence number for loss detection.',
    concept: 'Embedded data acquisition · quantisation · payload framing and CRC',
    formula: {
      label: 'Telemetry frame',
      code: 'payload = [seq:int16 | soil:uint8 | T:int16 | RH:uint8 | CRC:uint16]\npayload length = 16 bytes · CRC enabled · explicit header',
    },
    values: [
      { label: 'Node', get: (ctx) => `ESP32 + SX1276 · node ${ctx.zoneId}`, tag: simulatedTag },
      { label: 'Payload size', get: () => '16 bytes', tag: simulatedTag },
      { label: 'Integrity', get: () => 'CRC on · explicit header', tag: simulatedTag },
      { label: 'Soil value', get: (ctx) => fmt(ctx.frame.soil, 1, ' %'), tag: recordedTag },
      { label: 'Validity', get: (ctx) => (ctx.frame.valid ? 'valid (0…100 %)' : 'invalid — rejected'), tag: simulatedTag },
    ],
    dataTags: ['RECORDED', 'SIMULATED'],
    notes:
      'The ESP32 reads the sensors and converts the values into engineering units, then builds the telemetry frame and adds a sequence number and a CRC. ' +
      'Local processing reduces airtime and power, and rejects implausible values before transmission. ' +
      'The sequence number matters a lot because the server uses it to detect missing packets. ' +
      'The payload length is 16 bytes, the same assumption used in the MATLAB model.',
  },
  {
    number: 3,
    id: 'transmission',
    title: 'LoRa Packet Transmission',
    shortTitle: 'LoRa transmission',
    target: (ctx) => `node${ctx.zoneId}`,
    connection: { type: 'path', from: 'tx', to: 'gateway' },
    what: 'The SX1276 radio transmits the frame as LoRa chirps in the EU868 band. The packet is now in the air, travelling towards the gateway.',
    how: 'Chirp spread spectrum spreads each symbol over the configured bandwidth. With SF7, BW 125 kHz, CR 4/5, 8 preamble symbols and a 16-byte payload, the calculated time on air is 46.34 ms at 14 dBm.',
    why: 'LoRa provides long range at very low power, which is ideal for battery-powered field nodes. The airtime determines the achievable update rate and the duty-cycle budget.',
    concept: 'Chirp spread spectrum (CSS) · time on air · link budget · duty cycle',
    formula: {
      label: 'Semtech CSS airtime',
      code: 'T_sym = 2^SF / BW = 2^7 / 125 kHz = 1.024 ms\nT_air = (8 + 4.25 + 33) × 1.024 ms = 46.34 ms',
    },
    values: [
      { label: 'Radio', get: () => 'EU868 · 868.1 MHz · SF7 · BW 125 kHz', tag: simulatedTag },
      { label: 'Time on air', get: (ctx) => fmt(ctx.timeOnAirMs, 2, ' ms'), tag: modelTag },
      { label: 'TX power', get: () => '14 dBm', tag: simulatedTag },
      { label: 'Frame flight (animation)', get: (ctx) => fmt(ctx.latencyMs, 0, ' ms'), tag: modelTag },
      { label: 'Duty-cycle budget', get: () => '1 % (EU868 assumption)', tag: simulatedTag },
    ],
    dataTags: ['SIMULATED', 'MATLAB MODEL OUTPUT'],
    notes:
      'This is where the packet actually begins its journey over the radio. LoRa uses chirp spread spectrum modulation, ' +
      'and the time on air is computed from the Semtech formula: symbol time multiplied by the number of symbols. ' +
      'The current settings, SF7 and 125 kHz, give 46.34 milliseconds. ' +
      'The animation shows the packet in flight, but real wireless transmission would need SX1276 hardware.',
  },
  {
    number: 4,
    id: 'gateway',
    title: 'LoRa Gateway Reception',
    shortTitle: 'Gateway reception',
    target: () => 'gateway',
    connection: { type: 'path', from: 'gateway', to: 'server' },
    what: 'The gateway receives the LoRa frame, verifies its CRC and forwards the payload to the edge server over the backhaul link.',
    how: 'The gateway demodulates the chirps, checks the frame check sequence, timestamps the arrival, adds link metadata (RSSI/SNR) and forwards the frame to the server using an IP connection.',
    why: 'The gateway is the bridge between the long-range, low-power field network and the IP network where data can be stored and processed.',
    concept: 'LPWAN-to-IP gateway · CRC verification · received signal quality',
    formula: {
      label: 'Link budget (model)',
      code: 'RSSI = P_tx + G_tx + G_rx − PL(d)\nSNR = RSSI − N,  N = −174 + 10log10(BW) + NF',
    },
    values: [
      { label: 'Gateway status', get: (ctx) => ctx.signal.label, tag: simulatedTag },
      { label: 'RSSI', get: (ctx) => fmt(ctx.signal.rssiDbm, 1, ' dBm'), tag: modelTag },
      { label: 'SNR', get: (ctx) => fmt(ctx.signal.snrDb, 1, ' dB'), tag: modelTag },
      { label: 'Distance (model)', get: (ctx) => fmt(ctx.lora && ctx.lora.distanceM, 0, ' m'), tag: modelTag },
      { label: 'Delivery decision', get: (ctx) => (ctx.received ? 'CRC accepted, forwarded' : 'frame not received'), tag: recordedTag },
    ],
    dataTags: ['RECORDED', 'MATLAB MODEL OUTPUT'],
    notes:
      'The gateway receives the LoRa signal and verifies frame integrity via CRC, then adds RSSI/SNR and a timestamp. ' +
      'Its role is the bridge between the low-power LoRa network and the IP network. ' +
      'The RSSI and SNR values here come from the MATLAB link-budget model, not a field measurement. ' +
      'Reception success itself comes from the Packet received column in the recorded data.',
  },
  {
    number: 5,
    id: 'loss',
    title: 'Packet Loss Detection',
    shortTitle: 'Loss detection',
    target: (ctx) => (ctx.lostNow ? 'loss' : 'gateway'),
    connection: (ctx) => (ctx.lostNow ? null : { type: 'path', from: 'gateway', to: 'server' }),
    tone: (ctx) => (ctx.lostNow ? 'danger' : 'ok'),
    what: (ctx) => (ctx.lostNow
      ? 'A missing sequence number, a timeout or an invalid payload was detected: no trustworthy frame reached the processing chain, so the packet is counted as lost and the controller must not act on it.'
      : 'The loss detector compares the expected sequence number with the received frame. This frame arrived correctly, so no gap exists and the frame may proceed to the server.'),
    how: 'Every frame carries a sequence number. A missing number, an invalid payload or a timeout creates a loss event; the detector updates the loss counters and the consecutive-loss watchdog.',
    why: 'Acting on stale or missing data is unsafe. Loss detection makes link quality visible and lets the irrigation controller hold its last valid decision instead of inventing one.',
    concept: 'Sequence-number gap detection · PDR/PLR metrics · watchdog for consecutive losses',
    formula: {
      label: 'Packet delivery metrics',
      code: 'PDR [%] = N_received / N_transmitted × 100\nPLR [%] = 100 − PDR\nFail-safe trips after 3 consecutive lost frames',
    },
    values: [
      { label: 'Frame outcome', get: (ctx) => (ctx.lostNow ? 'LOST — no fresh telemetry' : 'received — no loss'), tag: recordedTag },
      { label: 'PDR', get: (ctx) => fmt(ctx.stats.pdr, 1, ' %'), tag: recordedTag },
      { label: 'PLR', get: (ctx) => fmt(ctx.stats.plr, 1, ' %'), tag: recordedTag },
      { label: 'Lost / sent', get: (ctx) => `${ctx.stats.lost} / ${ctx.stats.sent}`, tag: recordedTag },
      { label: 'Consecutive losses', get: (ctx) => String(ctx.stats.consecutiveLosses), tag: recordedTag },
    ],
    dataTags: ['RECORDED', 'SIMULATED'],
    notes:
      'Loss detection relies on sequence numbers: if a number is missing, the CRC fails, or the timeout expires, the packet is counted as lost. ' +
      'We compute the delivery ratio (PDR) and the loss ratio (PLR), and track the count of consecutive losses. ' +
      'If the packet arrived we declare "no loss" and continue to the server; if it was lost, the controller must not act on stale data. ' +
      'This stage is the basis for the red packets shown in the 3D scene.',
  },
  {
    number: 6,
    id: 'server',
    title: 'Edge Server Processing',
    shortTitle: 'Edge server',
    target: () => 'server',
    connection: { type: 'path', from: 'server', to: 'db' },
    what: 'The edge server validates the frame, normalises the units and prepares the record that will be stored and used by the control logic.',
    how: 'The server checks that the soil value is numeric and inside 0–100 %, verifies the sequence number, timestamps the record and runs the same documented control law as the MATLAB/VHDL implementation.',
    why: 'Central validation rejects corrupt frames, keeps a single source of truth and decouples the low-power field devices from the monitoring application.',
    concept: 'Edge computing · data validation · payload normalisation',
    formula: {
      label: 'Validity rule',
      code: 'valid = frame_received ∧ (0 ≤ soil ≤ 100 %)\ninvalid frame → treated exactly like a lost frame',
    },
    values: [
      { label: 'Frame valid', get: (ctx) => (ctx.frame.valid ? 'yes' : `no — ${ctx.frame.invalidReason || 'invalid'}`), tag: recordedTag },
      { label: 'Soil in range', get: (ctx) => fmt(ctx.frame.soil, 1, ' %'), tag: recordedTag },
      { label: 'Sequence number', get: (ctx) => `#${ctx.sample}`, tag: recordedTag },
      { label: 'Control law', get: () => 'hysteresis 30 % / 40 % + hold', tag: simulatedTag },
      { label: 'Record timestamp', get: (ctx) => ctx.arrivalTime || 'processing…', tag: simulatedTag },
    ],
    dataTags: ['RECORDED', 'SIMULATED'],
    notes:
      'The edge server validates the frame: the value must be numeric and within 0-100%, and the sequence number must not be a duplicate. ' +
      'It then applies the same control law used in MATLAB and VHDL, so the results stay consistent. ' +
      'This layer prevents corrupted data from reaching the database or the pump. ' +
      'An invalid frame is treated exactly like a lost frame, and no decision is taken from it.',
  },
  {
    number: 7,
    id: 'database',
    title: 'Database Storage',
    shortTitle: 'Database',
    target: () => 'database',
    connection: { type: 'path', from: 'db', to: 'screen' },
    what: 'The verified frame and the corresponding irrigation decision are appended to the time-series database.',
    how: 'Each record is keyed by the sample number and contains the sensor values, the link outcome, the controller state and a timestamp. The append-only schema makes the history auditable and reproducible.',
    why: 'The database preserves history for the charts, for post-run analysis and for auditing the controller decisions. It also allows a lost frame to be distinguished from a received one.',
    concept: 'Time-series schema · append-only storage · traceability',
    formula: {
      label: 'Stored record',
      code: 'record = {sample, timestamp, soil, T, RH, received, pump, decision_code}\nprimary key = sample (idempotent append)',
    },
    values: [
      { label: 'Frames processed', get: (ctx) => String(ctx.stats.sent), tag: recordedTag },
      { label: 'Stored in session', get: (ctx) => `${ctx.stats.sent} record(s)`, tag: simulatedTag },
      { label: 'Frame key', get: (ctx) => `#${ctx.sample}`, tag: recordedTag },
      { label: 'Pump decision', get: (ctx) => (ctx.decision.pump ? 'ON' : 'OFF'), tag: simulatedTag },
      { label: 'Storage type', get: () => 'in-memory time-series store', tag: simulatedTag },
    ],
    dataTags: ['RECORDED', 'SIMULATED'],
    notes:
      'The database stores the validated frame together with the irrigation decision, keyed by the sample number. ' +
      'Storage is time-series and append-only, which makes the record auditable and replayable. ' +
      'This is the source of the historical charts and of comparing the controller decision with the recorded one. ' +
      'In this version storage is an in-browser session store, not a real SQL server.',
  },
  {
    number: 8,
    id: 'decision',
    title: 'Smart Irrigation Decision',
    shortTitle: 'Control decision',
    target: () => 'station',
    connection: { type: 'link', from: 'station', to: 'pump' },
    tone: (ctx) => (ctx.decision.changed ? 'ok' : 'warm'),
    what: (ctx) => (ctx.lostNow
      ? 'No fresh telemetry is available, so the controller holds its previous command. It never invents a decision from stale data.'
      : `The controller applies the hysteresis law: ${ctx.decision.action}.`),
    how: 'Below 30 % the pump is switched ON; above 40 % it is switched OFF; inside the 30–40 % band the previous state is kept. If three consecutive frames are lost, the fail-safe watchdog forces the pump OFF.',
    why: 'Hysteresis prevents valve chatter around a single threshold. Holding on invalid or lost data is the safe engineering choice, and the watchdog protects against a long outage.',
    concept: 'Hysteresis control · state machine · fail-safe / watchdog',
    formula: {
      label: 'Documented control law',
      code: 'soil < 30 % → ON\nsoil > 40 % → OFF\n30 ≤ soil ≤ 40 % → hold previous state\ninvalid or lost frame → hold\n3 consecutive losses → fail-safe OFF',
    },
    values: [
      { label: 'Soil moisture', get: (ctx) => fmt(ctx.frame.soil, 1, ' %'), tag: recordedTag },
      { label: 'Thresholds', get: (ctx) => `ON < ${ctx.thresholds.dry} % · OFF > ${ctx.thresholds.wet} %`, tag: simulatedTag },
      { label: 'Previous state', get: (ctx) => (ctx.decision.previous ? 'ON' : 'OFF'), tag: simulatedTag },
      { label: 'New state', get: (ctx) => (ctx.decision.pump ? 'ON' : 'OFF'), tag: simulatedTag },
      { label: 'Reason code', get: (ctx) => ctx.decision.code, tag: simulatedTag },
    ],
    dataTags: ['RECORDED', 'SIMULATED'],
    notes:
      'The controller applies the hysteresis law: below 30% turn on, above 40% turn off, and in between keep the previous state. ' +
      'The benefit of the dead band is preventing repeated on/off switching around a single threshold. ' +
      'When data is lost or an invalid value arrives, no new decision is taken; the last decision is kept. ' +
      'After three consecutive loss events, the fail-safe activates and stops the pump as the safe state.',
  },
  {
    number: 9,
    id: 'pump',
    title: 'Pump Activation or Deactivation',
    shortTitle: 'Actuator',
    target: () => 'pump',
    connection: { type: 'link', from: 'station', to: 'pump' },
    tone: (ctx) => (ctx.decision.pump ? 'ok' : (ctx.decision.changed ? 'warm' : 'cyan')),
    what: (ctx) => {
      if (ctx.lostNow) return 'The frame is lost, so the pump command is held. No valve or relay action is taken on stale telemetry.';
      if (ctx.decision.changed) return `The controller command changes to pump ${ctx.decision.pump ? 'ON' : 'OFF'}; the relay follows the decision and the irrigation animation starts or stops.`;
      return 'The controller keeps the previous pump state because the soil value is inside the hysteresis band (or the command did not change).';
    },
    how: 'A relay module drives the low-voltage pump. The command is derived only from a valid received frame and the documented state machine; the 3D view animates the impeller and the water flow.',
    why: 'This is the physical action of the automation chain. The safe state is OFF, and the pump must never be switched using a missing or impossible measurement.',
    concept: 'Actuation · relay interlock · safe-state design',
    formula: {
      label: 'Actuator command',
      code: 'pump_cmd(t) = f(soil(t), pump_cmd(t−1), frame_valid)\npump_cmd ∈ {OFF, ON} · safe state = OFF',
    },
    values: [
      { label: 'Pump command', get: (ctx) => (ctx.decision.pump ? 'ON' : 'OFF'), tag: simulatedTag },
      { label: 'Command changed', get: (ctx) => (ctx.decision.changed ? 'yes' : 'no (hold)'), tag: simulatedTag },
      { label: 'Decision reason', get: (ctx) => ctx.decision.code, tag: simulatedTag },
      { label: 'Controller mode', get: (ctx) => ctx.mode, tag: simulatedTag },
      { label: 'Tank level', get: () => '70 % (visual only)', tag: simulatedTag },
    ],
    dataTags: ['SIMULATED'],
    notes:
      'This is the actual execution stage: the command reaches the relay and then the pump, and water starts moving through the pipes. ' +
      'The decision is taken only from a valid frame, and the safe state is OFF. ' +
      'While moisture stays between 30 and 40%, the pump state does not change, which prevents chatter. ' +
      'On loss, we keep the last decision and never run the pump based on a measurement that does not exist.',
  },
  {
    number: 10,
    id: 'dashboard',
    title: 'Dashboard Monitoring',
    shortTitle: 'Dashboard',
    target: () => 'station',
    connection: (ctx) => (ctx.lostNow ? null : { type: 'path', from: 'db', to: 'screen' }),
    tone: (ctx) => (ctx.lostNow ? 'danger' : 'ok'),
    what: (ctx) => (ctx.lostNow
      ? 'The dashboard records the loss, raises a link alert and keeps the last valid measurement visible. It does not present stale data as a fresh measurement.'
      : 'The dashboard updates the sensor values, charts, packet table and 3D labels with the frame that reached the database.'),
    how: 'The browser stores the processed frame in the session history, refreshes the Chart.js panels, updates the 3D labels and evaluates the alert rules (thresholds, loss ratio, invalid frames).',
    why: 'The operator needs situation awareness and traceability: what was measured, what the controller decided, and whether the link is healthy.',
    concept: 'HMI · observability · data provenance and alerting',
    formula: {
      label: 'Monitoring metrics',
      code: 'PDR_target ≥ 90 %\nlatency = T_air + forwarding + jitter (model)\nprovenance = SIMULATED | RECORDED | MODEL | MEASURED',
    },
    values: [
      { label: 'PDR', get: (ctx) => fmt(ctx.stats.pdr, 1, ' %'), tag: recordedTag },
      { label: 'Packets lost', get: (ctx) => String(ctx.stats.lost), tag: recordedTag },
      { label: 'Link state', get: (ctx) => ctx.signal.label, tag: recordedTag },
      { label: 'Frame shown', get: (ctx) => `#${ctx.sample}`, tag: recordedTag },
      { label: 'Data provenance', get: (ctx) => (ctx.measured ? 'MEASURED (live device)' : 'RECORDED / SIMULATED replay'), tag: recordedTag },
    ],
    dataTags: ['RECORDED', 'SIMULATED', 'MATLAB MODEL OUTPUT'],
    notes:
      'The dashboard is the operator interface: it shows the values, the charts, the link state and the packet log. ' +
      'Every value clearly carries its provenance tag: Recorded, Simulated, MATLAB Model Output or Measured. ' +
      'On loss it raises an alert and keeps the last valid value while marking it as stale, never showing it as a fresh measurement. ' +
      'This transparency matters a great deal in a graduation project, so simulated data is never mistaken for a real measurement.',
  },
];

/**
 * Interactive component explanations (click a component in the 3D view).
 */
export const COMPONENT_INFO = {
  sensor: {
    key: 'sensor',
    title: 'Capacitive Soil Moisture Sensor',
    role: 'Primary sensing element of the irrigation loop. It converts soil water content into an analog voltage that the ESP32 can sample.',
    how: 'The probe forms a capacitor whose dielectric is the surrounding soil. Water raises the dielectric permittivity, which changes the capacitance and therefore the output voltage. A two-point calibration maps the raw ADC value to 0–100 %.',
    why: 'Without a calibrated soil measurement the controller cannot know when irrigation is required. This is the physical variable the whole automation chain is built on.',
    specs: [
      'Output: analog 0–3.3 V (resistive divider / capacitive front-end)',
      'Measuring range used here: 0–100 % volumetric water content',
      'Calibration: dry-air and water-saturated reference points',
      'Installation: probe inserted 5–10 cm into the root zone',
      'Limitations: soil salinity, temperature drift and sensor ageing',
    ],
    dataTag: 'RECORDED (simulated dataset) / MEASURED when live',
    notes:
      'This sensor is the starting point of the chain. It acts as a capacitor where the soil is the dielectric; more water raises the dielectric constant and so the capacitance and voltage change. ' +
      'We convert the raw reading to a percentage with a two-point calibration. It must be installed 5-10 cm deep in the root zone. ' +
      'Its limitations include salinity, temperature and sensor ageing, which is why periodic calibration is needed.',
  },
  air: {
    key: 'air',
    title: 'Air Temperature & Humidity Node',
    role: 'Provides the environmental context (air temperature and relative humidity) that is transmitted together with the soil frame.',
    how: 'A DHT22-class sensor measures temperature with a thermistor and humidity with a capacitive polymer layer. The ESP32 reads it over a single-wire protocol and includes both values in the telemetry payload.',
    why: 'Soil moisture alone does not describe the crop environment: high temperature and low humidity increase evapotranspiration, so the same soil value may require different irrigation timing.',
    specs: [
      'Temperature accuracy: about ±0.5 °C',
      'Relative humidity accuracy: about ±2–5 %RH',
      'Sampling rate: 0.5 Hz maximum (2 s between reads)',
      'Interface: single-wire digital bus',
      'Shield: radiation shield / filter to protect the sensing element',
    ],
    dataTag: 'RECORDED (simulated dataset) / MEASURED when live',
    notes:
      'The air node measures temperature and relative humidity next to the field. A DHT22-class sensor gives an accuracy of about ±0.5 degrees and ±2-5% for humidity. ' +
      'These values matter because high temperature and low humidity increase evapotranspiration, so the same soil moisture may require faster irrigation. ' +
      'We use a radiation shield to protect the sensor from direct sunlight.',
  },
  node: {
    key: 'node',
    title: 'ESP32 + LoRa End Node',
    role: 'Field controller that samples the sensors, validates the values, builds the telemetry frame and transmits it over LoRa.',
    how: 'The ESP32 reads the ADC and the digital sensor, packs a 16-byte payload (sequence number, soil, temperature, humidity, CRC) and sends it to the SX1276 transceiver over SPI. The node can sleep between measurements to save energy.',
    why: 'Local acquisition and validation keep the radio traffic minimal and guarantee that only meaningful, sequenced frames reach the gateway.',
    specs: [
      'MCU: ESP32 dual-core, 240 MHz, 12-bit ADC',
      'Radio: SX1276 / RFM95, EU868, SF7, BW 125 kHz',
      'Payload: 16 bytes with CRC and explicit header',
      'Bus: SPI to the radio, ADC / one-wire to the sensors',
      'Energy: deep sleep between 60 s measurement cycles',
    ],
    dataTag: 'SIMULATED model of the embedded node',
    notes:
      'The ESP32 node is the brain of the field: it reads the sensors, validates the values, builds a 16-byte frame with a sequence number and a CRC, then sends it to the SX1276 radio over SPI. ' +
      'Local processing reduces the amount of data sent and ensures invalid frames never reach the gateway. ' +
      'The controller can enter deep sleep between measurements to save energy. ' +
      'In this simulation the node is a software model, not actual hardware.',
  },
  gateway: {
    key: 'gateway',
    title: 'LoRa Gateway',
    role: 'Receives LoRa frames from all field nodes and forwards them to the edge server over an IP backhaul.',
    how: 'The gateway demodulates the chirp-spread-spectrum signal, validates the CRC, records RSSI/SNR and timestamps, then forwards the payload to the server through MQTT, HTTP or a serial link.',
    why: 'It connects the low-power, long-range field network to the IP infrastructure where storage and control logic live. Without it, node data would never reach the dashboard.',
    specs: [
      'Band: EU868, 868.1 MHz, SF7–SF12',
      'Channels: 8 uplink channels (LoRaWAN-like assumption)',
      'Link metrics: RSSI and SNR added to each frame',
      'Backhaul: Ethernet / Wi-Fi / USB serial to the server',
      'Placement: elevated mast for line-of-sight coverage',
    ],
    dataTag: 'SIMULATED gateway model · RSSI/SNR = MATLAB MODEL OUTPUT',
    notes:
      'The gateway is the bridge between the LoRa network and the IP network. It receives frames, verifies the CRC and adds RSSI, SNR and a timestamp. ' +
      'It then forwards the data to the server over MQTT, HTTP or USB. ' +
      'Placing the gateway on an elevated mast matters for line-of-sight and field coverage. ' +
      'The RSSI and SNR values shown come from the MATLAB model, not a field measurement.',
  },
  server: {
    key: 'server',
    title: 'Edge Server / Control Service',
    role: 'Validates incoming frames, applies the irrigation control law and writes the processed record to the database.',
    how: 'The server receives the gateway payload, checks ranges and sequence numbers, recomputes the control state and exposes the result to the dashboard through an API or an internal event bus.',
    why: 'Central processing keeps the field nodes simple, guarantees that every recorded decision follows the same validated law and allows the dashboard to stay stateless.',
    specs: [
      'Input: MQTT / HTTP / Web Serial frames',
      'Validation: numeric values, 0–100 % soil range, sequence continuity',
      'Control law: hysteresis 30 % / 40 % with hold and fail-safe',
      'Output: normalised record + controller decision',
      'Deployment: local edge service (session store in this demo)',
    ],
    dataTag: 'SIMULATED service · inputs RECORDED',
    notes:
      'The edge server is the processing center: it receives the frame from the gateway, checks the values and the sequence number, and applies the control law. ' +
      'It then prepares a unified record it sends to the database and the dashboard. ' +
      'This separation keeps the field nodes simple and ensures every decision follows the same law. ' +
      'In this version the server is simulated inside the browser, not a real cloud service.',
  },
  database: {
    key: 'database',
    title: 'Time-Series Database',
    role: 'Stores every validated frame and controller decision so the history, charts and audits can be reconstructed.',
    how: 'Records are appended with the sample number as the primary key. Each row contains the timestamp, soil, temperature, humidity, delivery flag, pump state and decision code.',
    why: 'Historical data is needed to prove the controller behaviour, compute delivery ratios and compare the live controller with the recorded pump column.',
    specs: [
      'Model: append-only time-series records',
      'Key: sample number (idempotent writes)',
      'Fields: timestamp, soil, T, RH, received, pump, decision code',
      'Queries: rolling window for charts, full history for audit',
      'Retention: session store in this demo; SQL/InfluxDB in a real deployment',
    ],
    dataTag: 'SIMULATED storage · content RECORDED',
    notes:
      'The database stores every valid frame together with the controller decision. The key is the sample number, which prevents duplicates and makes writes replayable. ' +
      'The history is needed to compute delivery ratios, draw the charts, and compare the controller decision with the recorded Pump column. ' +
      'In the current version storage is inside the browser session; a real deployment would use SQL or InfluxDB. ' +
      'Everything stored here comes from recorded or simulated data, not a live measurement.',
  },
  pump: {
    key: 'pump',
    title: 'Irrigation Pump & Relay',
    role: 'Actuator of the irrigation loop. It converts the controller command into water flow through the pipe network.',
    how: 'A relay module switches the low-voltage pump. The command is accepted only from a valid received frame and the documented state machine; the 3D impeller and pipe texture animate the resulting flow.',
    why: 'The pump is the physical outcome of the automation. Its safe state is OFF, and it must never run on stale, missing or impossible sensor data.',
    specs: [
      'Actuation: relay-driven low-voltage pump',
      'Safe state: OFF (also after reset or 3 consecutive losses in fail-safe mode)',
      'Interlock: command only from a valid, received frame',
      'Status feedback: simulated relay/LED and water-flow animation',
      'Protection: dry-run protection would be required in real hardware',
    ],
    dataTag: 'SIMULATED actuator command',
    notes:
      'The pump is the physical output of the system. The relay turns the controller command into on or off. ' +
      'We only accept the command from a valid, received frame, and the safe state is OFF. ' +
      'In fail-safe mode the pump stops after three consecutive loss events. ' +
      'The motion in the pipes and the impeller in the 3D scene is a visual representation, not a real flow measurement. ' +
      'Real hardware would need dry-run protection added.',
  },
  tank: {
    key: 'tank',
    title: 'Water Tank',
    role: 'Stores the water buffer that feeds the pump and the drip manifold.',
    how: 'Water is drawn from the tank by the pump and distributed through the main pipe and field risers. In this digital twin the tank level is a fixed visual value; no level sensor is modelled.',
    why: 'A tank decouples the water supply from the irrigation schedule. In a real farm, a low level would stop the pump to avoid dry running.',
    specs: [
      'Capacity: visual model (no physical volume computed)',
      'Level indication: 70 % decorative value, not a measurement',
      'Outlet: bottom pipe to the pump inlet',
      'Real sensor option: float switch or ultrasonic level sensor',
      'Protection: dry-run interlock when the level is too low',
    ],
    dataTag: 'SIMULATED visualisation — no level sensor',
    notes:
      'The tank provides the water reserve that feeds the pump and then the pipe network. ' +
      'In this digital twin the water level is a fixed visual value (70%), not a reading from a level sensor. ' +
      'On a real farm we would add a float switch or an overhead distance sensor, and stop the pump if the level drops. ' +
      'This prevents dry running and protects the pump.',
  },
  station: {
    key: 'station',
    title: 'Central Monitoring Station',
    role: 'Control room and HMI: displays the processed telemetry, the irrigation state, the packet log, the alerts and the 3D digital twin.',
    how: 'The station screen renders the values of the current frame and the link state. The browser dashboard adds Chart.js history, the 3D labels, the packet stage chain and the diagnostics.',
    why: 'The operator must be able to verify what the system measured, what it decided and whether the communication link is healthy. The station is also the audit point for the data provenance labels.',
    specs: [
      'HMI: live values, charts, packet table, alerts, diagnostics',
      '3D twin: labels, packet animation, component highlights',
      'Provenance: SIMULATED / RECORDED / MATLAB MODEL OUTPUT / MEASURED',
      'Presentation: guided tour with presenter notes',
      'Control: threshold changes, hold / fail-safe mode selection',
    ],
    dataTag: 'SIMULATED HMI · displays RECORDED and MODEL values',
    notes:
      'The monitoring station is the control room: a screen showing current values, pump state, the packet log and alerts, alongside the 3D digital twin. ' +
      'In the browser we add the charts, the self-diagnostics and the presentation mode. ' +
      'Its core role is letting the operator see what was measured, what the system decided, and whether the link is healthy. ' +
      'Every value on the screen carries a provenance tag, so the simulation is never shown as a real measurement.',
  },
};

export const PRESENTATION_TOTAL = PRESENTATION_STAGES.length;

export function stageByNumber(number) {
  return PRESENTATION_STAGES.find((stage) => stage.number === number) || null;
}

export function componentKeyForId(id) {
  if (!id) return null;
  const zoneMatch = /^(sensor|node)([A-D])$/.exec(id);
  if (zoneMatch) return zoneMatch[1];
  return COMPONENT_INFO[id] ? id : null;
}

export function componentForId(id) {
  const key = componentKeyForId(id);
  if (!key) return null;
  const base = COMPONENT_INFO[key];
  const zone = /[A-D]$/.test(id) ? id.slice(-1) : null;
  return {
    ...base,
    name: zone ? `${base.title} — Field ${zone}` : base.title,
    clickedId: id,
    zone,
  };
}
