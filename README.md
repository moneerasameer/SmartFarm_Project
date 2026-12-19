# Smart Farm Simulation

A software simulation of a smart-irrigation system, modeling soil/air sensors, an
ESP32 + LoRa field node, a gateway, a control server and a pump across MATLAB,
VHDL, SystemC and a 3D web dashboard. All data is synthetic: it is generated or
replayed from a recorded CSV, not read from real hardware.

**Live demo:** https://moneerasameer.github.io/SmartFarm_Project/web3d/

**Team:** Moneera S. Shanaa (Student ID: S1135265) — individual project

## Folders

| Folder | Contents |
| --- | --- |
| `web3d/` | 3D digital-twin dashboard (Three.js) |
| `python_dashboard/` | Streamlit dashboard + Farm Intelligence Center |
| `matlab/` | Control-law and LoRa link-budget simulation |
| `vhdl/` | Irrigation controller + self-checking testbench |
| `systemc/` | SystemC model of the same controller |
| `integration/` | Cross-component checks tying every part together |
| `data/` | Recorded sensor dataset used by every component |
| `results/` | Generated figures, logs and CSVs from the runs below |

## How to run

- **3D dashboard:** `./web3d/run_web.sh`, then open the printed URL.
- **Python dashboard:** `pip install -r python_dashboard/requirements.txt`, then
  `streamlit run python_dashboard/app.py`.
- **MATLAB:** run `matlab/smart_farm_complete.m`, then `matlab/lora_link_simulation.m`.
- **VHDL (GHDL):** `./vhdl/run_ghdl.sh`.
- **SystemC:** `cd systemc && make run`.
- **Everything + cross-checks:** `./integration/run_integration.sh`.
- **Tests:** `./web3d/tests/run_browser_checks.sh` and `python python_dashboard/tests/run_tests.py`.
  (`test_farm_intel.py` needs example files that are not included in this repository.)

## Use of AI tools

I used AI tools to write and improve the code, design the dashboard, translate
text into English, and organize the repository.
