const path = require('node:path');
const os = require('node:os');
const root = path.join(__dirname, 'ecc');
process.env.CLAUDE_PLUGIN_ROOT = root;
process.env.CLAUDE_CONFIG_DIR = path.join(os.homedir(), '.shiqi-ecc');
process.env.ECC_AGENT_DATA_HOME = process.env.CLAUDE_CONFIG_DIR;
require('./ecc/scripts/hooks/session-start-bootstrap.js');
