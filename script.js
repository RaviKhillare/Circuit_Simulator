const canvas = document.getElementById('circuitCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const statusBanner = document.getElementById('statusBanner');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const controlPanel = document.getElementById('controlPanel');
const panelTitle = document.getElementById('panelTitle');
const voltageControl = document.getElementById('voltageControl');
const resistanceControl = document.getElementById('resistanceControl');
const voltageSlider = document.getElementById('voltageSlider');
const voltageValue = document.getElementById('voltageValue');
const resistanceSlider = document.getElementById('resistanceSlider');
const resistanceValue = document.getElementById('resistanceValue');
const readoutResistance = document.getElementById('readoutResistance');
const readoutCurrent = document.getElementById('readoutCurrent');
const warningCard = document.getElementById('warningCard');
const warningMessage = document.getElementById('warningMessage');
const formulaExpl = document.getElementById('formulaExpl');
const deleteBtn = document.getElementById('deleteBtn');
const clearBtn = document.getElementById('clearBtn');

// Canvas setup
let width = canvas.parentElement.clientWidth;
let height = canvas.parentElement.clientHeight;
canvas.width = width;
canvas.height = height;

window.addEventListener('resize', () => {
    width = canvas.parentElement.clientWidth;
    height = canvas.parentElement.clientHeight;
    canvas.width = width;
    canvas.height = height;
});

// Simulation Constants & State
const SNAP_RADIUS = 20;
let components = [];
let wires = [];
let selectedComponent = null;
let circuitClosed = false;
let currentFlow = 0; // Amperes
let globalTime = 0;

// Base Component Class
class Component {
    constructor(x, y, type) {
        this.id = Math.random().toString(36).substr(2, 9);
        this.x = x;
        this.y = y;
        this.type = type;
        this.width = 80;
        this.height = 40;
        this.terminals = [
            { xOffset: -this.width/2, yOffset: 0, connectedTo: null }, // Left
            { xOffset: this.width/2, yOffset: 0, connectedTo: null }   // Right
        ];
        this.resistance = 0; 
        this.voltage = 0;
        this.isDragging = false;
    }

    getAbsTerminals() {
        return this.terminals.map(t => ({
            ...t,
            absX: this.x + t.xOffset,
            absY: this.y + t.yOffset
        }));
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        // Selection highlight
        if (selectedComponent === this) {
            ctx.shadowColor = '#3b82f6';
            ctx.shadowBlur = 15;
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 2;
            ctx.strokeRect(-this.width/2 - 5, -this.height/2 - 5, this.width + 10, this.height + 10);
            ctx.shadowBlur = 0;
        }

        this.drawShape(ctx);
        ctx.restore();

        // Draw terminals
        const absTerms = this.getAbsTerminals();
        absTerms.forEach(t => {
            ctx.beginPath();
            ctx.arc(t.absX, t.absY, 6, 0, Math.PI * 2);
            ctx.fillStyle = t.connectedTo ? '#10b981' : '#3b82f6';
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
        });
    }

    drawShape(ctx) {} // Overridden

    containsPoint(px, py) {
        return px >= this.x - this.width/2 && px <= this.x + this.width/2 &&
               py >= this.y - this.height/2 && py <= this.y + this.height/2;
    }
}

class Battery extends Component {
    constructor(x, y) {
        super(x, y, 'battery');
        this.voltage = 9; // Default 9V
    }

    drawShape(ctx) {
        // Left (-)
        ctx.fillStyle = '#333';
        ctx.fillRect(-this.width/2, -this.height/4, 10, this.height/2);
        // Middle body
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.fillRect(-this.width/2 + 10, -this.height/2, this.width - 20, this.height);
        ctx.strokeRect(-this.width/2 + 10, -this.height/2, this.width - 20, this.height);
        // Right (+)
        ctx.fillStyle = '#10b981';
        ctx.fillRect(-this.width/2 + 10, -this.height/2, this.width/2 - 10, this.height);
        
        // Plus minus labels
        ctx.fillStyle = '#fff';
        ctx.font = '16px Inter';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', 20, 0);
        ctx.fillText('-', -20, 0);
        ctx.font = '12px Inter';
        ctx.fillText(this.voltage + 'V', 0, -this.height/2 - 15);
    }
}

class Resistor extends Component {
    constructor(x, y) {
        super(x, y, 'resistor');
        this.resistance = 10; // Default 10 ohms
    }

    drawShape(ctx) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        // Zigzag pattern
        ctx.beginPath();
        ctx.moveTo(-this.width/2, 0);
        const w = this.width;
        const steps = 6;
        const stepW = w / steps;
        
        for(let i=1; i<steps; i++) {
            let yOffset = (i%2 === 0) ? -15 : 15;
            ctx.lineTo(-this.width/2 + i*stepW, yOffset);
        }
        ctx.lineTo(this.width/2, 0);
        ctx.stroke();
        
        ctx.fillStyle = '#fff';
        ctx.font = '12px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(this.resistance + 'Ω', 0, -25);
    }
}

class Bulb extends Component {
    constructor(x, y) {
        super(x, y, 'bulb');
        this.resistance = 15; // internal resistance
        this.height = 60;
    }

    drawShape(ctx) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        // Base connection lines
        ctx.beginPath();
        ctx.moveTo(-this.width/2, 0);
        ctx.lineTo(-10, 0);
        ctx.lineTo(-10, -10);
        ctx.moveTo(this.width/2, 0);
        ctx.lineTo(10, 0);
        ctx.lineTo(10, -10);
        ctx.stroke();

        // Bulb glass
        ctx.beginPath();
        ctx.arc(0, -20, 20, 0, Math.PI * 2);
        
        // Glow effect
        if (circuitClosed && currentFlow > 0) {
            let intensity = Math.min(1, currentFlow / 2); // normalize brightness
            ctx.fillStyle = `rgba(250, 204, 21, ${0.4 + intensity * 0.6})`;
            ctx.shadowColor = '#facc15';
            ctx.shadowBlur = 10 + intensity * 40;
            ctx.fill();
            ctx.shadowBlur = 0;
            // Filament glowing
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 3;
        } else {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.fill();
            // Filament off
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 2;
        }
        ctx.stroke();

        // Filament
        ctx.beginPath();
        ctx.moveTo(-10, -10);
        ctx.lineTo(-5, -25);
        ctx.lineTo(5, -25);
        ctx.lineTo(10, -10);
        ctx.stroke();
    }
}

class Switch extends Component {
    constructor(x, y) {
        super(x, y, 'switch');
        this.isClosed = false;
        this.resistance = Infinity; 
    }

    toggle() {
        this.isClosed = !this.isClosed;
        this.resistance = this.isClosed ? 0.01 : Infinity; // tiny resistance when closed
        updateCircuit();
    }

    drawShape(ctx) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.fillStyle = '#fff';
        
        // Left terminal pad
        ctx.beginPath();
        ctx.arc(-this.width/2 + 15, 0, 4, 0, Math.PI*2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-this.width/2, 0);
        ctx.lineTo(-this.width/2 + 15, 0);
        ctx.stroke();

        // Right terminal pad
        ctx.beginPath();
        ctx.arc(this.width/2 - 15, 0, 4, 0, Math.PI*2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(this.width/2, 0);
        ctx.lineTo(this.width/2 - 15, 0);
        ctx.stroke();

        // Switch arm
        ctx.beginPath();
        ctx.moveTo(-this.width/2 + 15, 0);
        if (this.isClosed) {
            ctx.lineTo(this.width/2 - 15, 0);
        } else {
            ctx.lineTo(this.width/2 - 5, -20); // open upward
        }
        ctx.lineWidth = 3;
        ctx.stroke();
        
        // Click area hint
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fillRect(-20, -25, 40, 30);
    }
}

// Special Wire Class (it connects terminals visually via dragging ends)
class Wire {
    constructor(x, y) {
        this.type = 'wire';
        this.id = Math.random().toString(36).substr(2, 9);
        this.p1 = { x: x - 40, y: y, connectedTo: null, isEnd: true };
        this.p2 = { x: x + 40, y: y, connectedTo: null, isEnd: true };
        this.terminals = [this.p1, this.p2]; // Array to treat it uniformly later
        this.resistance = 0.01;
        this.voltage = 0;
    }

    getAbsTerminals() {
        return [
            { id: this.id+'_1', absX: this.p1.x, absY: this.p1.y, parent: this, index: 0 },
            { id: this.id+'_2', absX: this.p2.x, absY: this.p2.y, parent: this, index: 1 }
        ];
    }

    draw(ctx) {
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 4;
        
        if (selectedComponent === this) {
            ctx.shadowColor = '#3b82f6';
            ctx.shadowBlur = 10;
        }

        ctx.beginPath();
        ctx.moveTo(this.p1.x, this.p1.y);
        ctx.lineTo(this.p2.x, this.p2.y);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Draw ends
        [this.p1, this.p2].forEach(p => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
            ctx.fillStyle = '#3b82f6';
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
        });
    }

    containsPoint(px, py) {
        // Distance from point to line segment
        const A = px - this.p1.x;
        const B = py - this.p1.y;
        const C = this.p2.x - this.p1.x;
        const D = this.p2.y - this.p1.y;
        
        const dot = A * C + B * D;
        const len_sq = C * C + D * D;
        let param = -1;
        if (len_sq != 0) param = dot / len_sq;
        
        let xx, yy;
        if (param < 0) {
            xx = this.p1.x; yy = this.p1.y;
        } else if (param > 1) {
            xx = this.p2.x; yy = this.p2.y;
        } else {
            xx = this.p1.x + param * C;
            yy = this.p1.y + param * D;
        }
        
        const dx = px - xx;
        const dy = py - yy;
        return Math.sqrt(dx * dx + dy * dy) < 10;
    }
}

// Global Drag State
let activeDragging = null; 
let activeDragType = null; // 'component', 'wireEnd1', 'wireEnd2'
let dragOffsetX = 0, dragOffsetY = 0;

function getTerminalAtPoint(x, y) {
    let allIter = [...components, ...wires];
    for (let comp of allIter) {
        if(comp.type === 'wire') {
            if (Math.hypot(comp.p1.x - x, comp.p1.y - y) < SNAP_RADIUS) return { comp, end: 'p1' };
            if (Math.hypot(comp.p2.x - x, comp.p2.y - y) < SNAP_RADIUS) return { comp, end: 'p2' };
        } else {
            let terms = comp.getAbsTerminals();
            if (Math.hypot(terms[0].absX - x, terms[0].absY - y) < SNAP_RADIUS) return { comp, end: 0 };
            if (Math.hypot(terms[1].absX - x, terms[1].absY - y) < SNAP_RADIUS) return { comp, end: 1 };
        }
    }
    return null;
}

// Interactions
canvas.addEventListener('mousedown', e => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    selectedComponent = null;

    // 1. Check if clicking on a switch to toggle it
    for (let comp of components) {
        if (comp.type === 'switch' && pxRectDist(x, y, comp.x, comp.y, 40, 30)) {
            comp.toggle();
            return; // handled
        }
    }

    // 2. Check if clicking on wire ends
    for (let w of wires) {
        if (Math.hypot(w.p1.x - x, w.p1.y - y) < 12) {
            activeDragging = w;
            activeDragType = 'p1';
            selectedComponent = w;
            showProperties(w);
            return;
        }
        if (Math.hypot(w.p2.x - x, w.p2.y - y) < 12) {
            activeDragging = w;
            activeDragType = 'p2';
            selectedComponent = w;
            showProperties(w);
            return;
        }
    }

    // 3. Check if clicking on component body/wire body
    let found = false;
    for (let comp of [...components, ...wires].reverse()) {
        if (comp.containsPoint(x, y)) {
            activeDragging = comp;
            activeDragType = 'component';
            selectedComponent = comp;
            if(comp.type !== 'wire') {
                dragOffsetX = x - comp.x;
                dragOffsetY = y - comp.y;
            } else {
                // dragging whole wire
                dragOffsetX = x;
                dragOffsetY = y;
            }
            showProperties(comp);
            found = true;
            break;
        }
    }

    if (!found) {
        hideProperties();
    }
});

function pxRectDist(px, py, cx, cy, w, h) {
    return px >= cx - w/2 && px <= cx + w/2 && py >= cy - h/2 && py <= cy + h/2;
}

canvas.addEventListener('mousemove', e => {
    if (!activeDragging) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (activeDragging.type === 'wire' && activeDragType !== 'component') {
        // Dragging wire end
        activeDragging[activeDragType].x = x;
        activeDragging[activeDragType].y = y;
    } else if (activeDragging.type === 'wire' && activeDragType === 'component') {
        // Dragging whole wire
        let dx = x - dragOffsetX;
        let dy = y - dragOffsetY;
        activeDragging.p1.x += dx; activeDragging.p1.y += dy;
        activeDragging.p2.x += dx; activeDragging.p2.y += dy;
        dragOffsetX = x; dragOffsetY = y;
    } else {
        // Dragging normal component
        activeDragging.x = x - dragOffsetX;
        activeDragging.y = y - dragOffsetY;
    }
    updateCircuit(); // Live preview snapping visually if we wanted...
});

canvas.addEventListener('mouseup', () => {
    if (activeDragging) {
        // Snap logic: Check if dropped near another terminal
        snapTerminals();
        
        activeDragging = null;
        activeDragType = null;
        updateCircuit();
    }
});

// Toolbox drag and drop
const toolItems = document.querySelectorAll('.tool-item');
toolItems.forEach(item => {
    item.addEventListener('dragstart', e => {
        e.dataTransfer.setData('type', item.dataset.type);
    });
});

canvas.addEventListener('dragover', e => {
    e.preventDefault();
});

canvas.addEventListener('drop', e => {
    e.preventDefault();
    const type = e.dataTransfer.getData('type');
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    let newComp;
    switch(type) {
        case 'battery': newComp = new Battery(x, y); break;
        case 'resistor': newComp = new Resistor(x, y); break;
        case 'bulb': newComp = new Bulb(x, y); break;
        case 'switch': newComp = new Switch(x, y); break;
        case 'wire': newComp = new Wire(x, y); wires.push(newComp); break;
    }

    if (newComp && type !== 'wire') {
        components.push(newComp);
    }
    
    selectedComponent = newComp || wires[wires.length-1];
    showProperties(selectedComponent);
    updateCircuit();
});

function snapTerminals() {
    // If wire end is released near a component terminal, snap to it.
    let allComps = [...components, ...wires];
    
    // reset visual connection state
    for(let c of components) c.terminals.forEach(t => t.connectedTo = null);
    for(let w of wires) { w.p1.connectedTo = null; w.p2.connectedTo = null; }

    // Rebuild connections based on geometric distance
    let terminals = [];
    components.forEach(c => {
        let abs = c.getAbsTerminals();
        terminals.push({x: abs[0].absX, y: abs[0].absY, c: c, ti: 0});
        terminals.push({x: abs[1].absX, y: abs[1].absY, c: c, ti: 1});
    });
    wires.forEach(w => {
        terminals.push({x: w.p1.x, y: w.p1.y, c: w, end: 'p1'});
        terminals.push({x: w.p2.x, y: w.p2.y, c: w, end: 'p2'});
    });

    for(let i=0; i<terminals.length; i++) {
        for(let j=i+1; j<terminals.length; j++) {
            let d = Math.hypot(terminals[i].x - terminals[j].x, terminals[i].y - terminals[j].y);
            if (d < SNAP_RADIUS) {
                // Snap visually
                let avgX = (terminals[i].x + terminals[j].x)/2;
                let avgY = (terminals[i].y + terminals[j].y)/2;
                
                // Adjust position
                if(terminals[i].c.type === 'wire') {
                    terminals[i].c[terminals[i].end].x = avgX;
                    terminals[i].c[terminals[i].end].y = avgY;
                }
                if(terminals[j].c.type === 'wire') {
                    terminals[j].c[terminals[j].end].x = avgX;
                    terminals[j].c[terminals[j].end].y = avgY;
                }
            }
        }
    }
}

// Circuit Solver
let circuitPath = [];

function updateCircuit() {
    circuitClosed = false;
    currentFlow = 0;
    circuitPath = [];
    
    let battery = components.find(c => c.type === 'battery');
    if (!battery) {
        setWarning('No power source (Battery) found.');
        return;
    }

    // Build Graph
    let allComps = [...components, ...wires];
    let nodes = [];
    
    // geometric grouping
    let terminals = [];
    components.forEach(c => {
        let abs = c.getAbsTerminals();
        terminals.push({x: abs[0].absX, y: abs[0].absY, comp: c, isLeft: true});
        terminals.push({x: abs[1].absX, y: abs[1].absY, comp: c, isLeft: false});
    });
    wires.forEach(w => {
        terminals.push({x: w.p1.x, y: w.p1.y, comp: w, isLeft: true});
        terminals.push({x: w.p2.x, y: w.p2.y, comp: w, isLeft: false});
    });

    // find connected components
    let adjacencyList = new Map();
    allComps.forEach(c => adjacencyList.set(c, []));

    for(let i=0; i<terminals.length; i++) {
        for(let j=i+1; j<terminals.length; j++) {
            if(terminals[i].comp === terminals[j].comp) continue; // skip same component internal loop here
            let d = Math.hypot(terminals[i].x - terminals[j].x, terminals[i].y - terminals[j].y);
            if (d < SNAP_RADIUS) {
                // Connection found!
                adjacencyList.get(terminals[i].comp).push(terminals[j].comp);
                adjacencyList.get(terminals[j].comp).push(terminals[i].comp);
                
                // Mark visually
                if(terminals[i].comp.type !== 'wire') terminals[i].comp.terminals[terminals[i].isLeft?0:1].connectedTo = true;
                if(terminals[j].comp.type !== 'wire') terminals[j].comp.terminals[terminals[j].isLeft?0:1].connectedTo = true;
            }
        }
    }

    // DFS to find path from battery terminal 0 across graph to battery terminal 1
    // Actually we need to explicitly traverse through components.
    // Graph nodes = Components. Edges = physical connections.
    let path = findCircuitLoop(battery, adjacencyList);
    
    if (path) {
        // Calculate total resistance
        let totalR = 0;
        path.forEach(c => {
            if (c.type !== 'battery') totalR += c.resistance;
        });

        if (totalR < 0.1) {
            // Short circuit!
            setWarning('Short Circuit! Resistance is too low.');
            circuitClosed = true; // Visually we can show danger
            currentFlow = Infinity; // Overload
        } else {
            circuitClosed = true;
            currentFlow = battery.voltage / totalR;
            circuitPath = path;
            setStatusClosed(currentFlow, totalR, battery.voltage);
        }
    } else {
        setStatusOpen();
    }
}

function findCircuitLoop(battery, adjList) {
    // To ensure we go through the circuit, we must leave the battery, traverse others, and return.
    let visited = new Set();
    let path = [];
    
    // We treat the graph as component-to-component traversal.
    function dfs(curr, prev) {
        visited.add(curr);
        path.push(curr);

        if (curr === battery && prev !== null) {
            return true; // Loop found back to battery
        }

        let neighbors = adjList.get(curr) || [];
        for (let next of neighbors) {
            // If switch is open, connection is infinite resistance but let's halt traversal to be safe
            if (curr.type === 'switch' && !curr.isClosed) continue;
            if (next.type === 'switch' && !next.isClosed) continue;
            
            // To prevent immediate backtrack
            if (next !== prev) {
                // If we reach battery, we found a closed loop
                if (next === battery) {
                    path.push(battery);
                    return true;
                }
                
                if (!visited.has(next)) {
                    if (dfs(next, curr)) return true;
                }
            }
        }
        
        path.pop();
        visited.delete(curr);
        return false;
    }
    
    // Start DFS from battery
    let neighbors = adjList.get(battery) || [];
    if(neighbors.length === 0) return null;
    
    for (let first of neighbors) {
        if (dfs(first, battery)) {
            // Remove the duplicate battery at the end
            path.pop();
            return path;
        }
    }
    return null; // No complete loop
}

function render() {
    ctx.clearRect(0, 0, width, height);

    // Draw wires first (behind)
    wires.forEach(w => w.draw(ctx));
    
    // Draw components
    components.forEach(c => c.draw(ctx));

    // Draw electric current animation if closed
    if (circuitClosed && currentFlow > 0 && currentFlow !== Infinity && circuitPath.length > 0) {
        drawCurrentAnimation();
    }

    globalTime += 1;
    requestAnimationFrame(render);
}

function drawCurrentAnimation() {
    ctx.fillStyle = '#facc15';
    let speed = Math.min(5, Math.max(1, currentFlow * 2)); // Speed based on current
    let dotOffset = (globalTime * speed) % 20;

    // A simple visualization: draw dots around snapping points and component lines
    // To do an exact path tracing requires vectorizing the path, which is complex.
    // Instead we draw a pulsing glow on the wires in the path.
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#facc15';
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.5 + Math.sin(globalTime * 0.1)*0.3})`;
    
    circuitPath.forEach(c => {
        if (c.type === 'wire') {
            // Animate dashes on wire
            ctx.setLineDash([5, 15]);
            ctx.lineDashOffset = -globalTime * speed;
            ctx.beginPath();
            ctx.moveTo(c.p1.x, c.p1.y);
            ctx.lineTo(c.p2.x, c.p2.y);
            ctx.stroke();
            ctx.setLineDash([]);
        } 
    });
    ctx.shadowBlur = 0;
}

// UI Handlers
function showProperties(comp) {
    controlPanel.classList.remove('hidden');
    let title = comp.type.charAt(0).toUpperCase() + comp.type.slice(1);
    panelTitle.textContent = title;

    voltageControl.style.display = 'none';
    resistanceControl.style.display = 'none';

    if (comp.type === 'battery') {
        voltageControl.style.display = 'block';
        voltageSlider.value = comp.voltage;
        voltageValue.textContent = comp.voltage;
    } else if (comp.type === 'resistor') {
        resistanceControl.style.display = 'block';
        resistanceSlider.value = comp.resistance;
        resistanceValue.textContent = comp.resistance;
    }
}

function hideProperties() {
    controlPanel.classList.add('hidden');
}

voltageSlider.addEventListener('input', e => {
    if (selectedComponent && selectedComponent.type === 'battery') {
        selectedComponent.voltage = parseFloat(e.target.value);
        voltageValue.textContent = selectedComponent.voltage;
        updateCircuit();
    }
});

resistanceSlider.addEventListener('input', e => {
    if (selectedComponent && selectedComponent.type === 'resistor') {
        selectedComponent.resistance = parseFloat(e.target.value);
        resistanceValue.textContent = selectedComponent.resistance;
        updateCircuit();
    }
});

deleteBtn.addEventListener('click', () => {
    if (selectedComponent) {
        components = components.filter(c => c !== selectedComponent);
        wires = wires.filter(w => w !== selectedComponent);
        selectedComponent = null;
        hideProperties();
        updateCircuit();
    }
});

clearBtn.addEventListener('click', () => {
    components = [];
    wires = [];
    selectedComponent = null;
    hideProperties();
    updateCircuit();
});

function setStatusOpen() {
    statusBanner.style.borderColor = 'rgba(255, 255, 255, 0.05)';
    statusBanner.style.background = 'rgba(0, 0, 0, 0.2)';
    statusDot.className = 'status-dot';
    statusText.textContent = 'Open Circuit';
    statusText.style.color = 'var(--text-main)';
    
    readoutCurrent.textContent = '0.00';
    readoutResistance.textContent = '∞';
    formulaExpl.textContent = `0.00 A = 0 V / ∞ Ω`;
    
    warningCard.style.display = 'none';
}

function setStatusClosed(i, r, v) {
    statusDot.className = 'status-dot closed';
    statusText.textContent = 'Circuit Closed';
    statusText.style.color = 'var(--success)';
    
    readoutCurrent.textContent = i.toFixed(2);
    readoutResistance.textContent = r.toFixed(1);
    formulaExpl.textContent = `${i.toFixed(2)} A = ${v} V / ${r.toFixed(1)} Ω`;
    
    warningCard.style.display = 'none';
}

function setWarning(msg) {
    statusDot.className = 'status-dot error';
    statusText.textContent = 'Error';
    statusText.style.color = 'var(--danger)';
    
    warningCard.style.display = 'block';
    warningMessage.textContent = msg;
    
    readoutCurrent.textContent = 'MAX';
    readoutResistance.textContent = '0.0';
    formulaExpl.textContent = `Overload!`;
}

// Start app
requestAnimationFrame(render);
