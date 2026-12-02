export class Block {
    constructor(index, timestamp, data, previousHash = '') {
        this.index = index;
        this.timestamp = timestamp;
        this.data = data;
        this.previousHash = previousHash;
        this.hash = '';
    }
}

export class Blockchain {
    constructor() {
        this.chain = [];
        this.ready = this.init();
    }

    async init() {
        const saved = localStorage.getItem('electrohub_chain');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                if (!Array.isArray(parsed) || parsed.length === 0) {
                    throw new Error('Invalid saved chain');
                }
                this.chain = parsed;
                if (!await this.validateLoadedChain()) {
                    console.warn('Tampered local blockchain detected; the saved chain will not be used.');
                    this.chain = [];
                } else {
                    return;
                }
            } catch (e) {
                console.error("Error parsing blockchain from localStorage:", e);
                this.chain = [];
            }
        }
        // Create genesis block if no saved chain or parsing failed
        const genesis = new Block(0, new Date().toISOString(), { type: 'genesis' }, '0');
        genesis.hash = await this.computeHash(genesis);
        this.chain = [genesis];
        this.save();
    }

    async validateLoadedChain() {
        if (this.chain.length === 0) return false;
        const genesis = this.chain[0];
        if (genesis.index !== 0 || genesis.previousHash !== '0') return false;
        if (genesis.hash !== await this.computeHash(genesis)) return false;
        for (let i = 1; i < this.chain.length; i++) {
            const currentBlock = this.chain[i];
            const previousBlock = this.chain[i - 1];
            if (currentBlock.index !== i) {
                console.error(`Tamper detected at block ${i}: Index mismatch.`);
                return false;
            }
            if (currentBlock.index !== i) return false;
            if (currentBlock.hash !== await this.computeHash(currentBlock)) return false;
            if (currentBlock.previousHash !== previousBlock.hash) return false;
        }
        return true;
    }

    async computeHash(block) {
        const data = block.index + block.previousHash + block.timestamp + JSON.stringify(block.data);
        const enc = new TextEncoder();
        const buf = await crypto.subtle.digest('SHA-256', enc.encode(data));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    async addBlock(data) {
        await this.ready; // Ensure blockchain is initialized
        const latest = this.chain[this.chain.length - 1];
        const newBlock = new Block(this.chain.length, new Date().toISOString(), data, latest.hash);
        newBlock.hash = await this.computeHash(newBlock);
        this.chain.push(newBlock);
        this.save();
    }

        async isChainValid() {
        await this.ready;
            if (this.chain.length === 0) return false;
            const genesis = this.chain[0];
            if (genesis.index !== 0 || genesis.previousHash !== '0') return false;
            if (genesis.hash !== await this.computeHash(genesis)) return false;
            for (let i = 1; i < this.chain.length; i++) {
            const currentBlock = this.chain[i];
            const previousBlock = this.chain[i - 1];

            // Verify current block's hash
            const recalculatedHash = await this.computeHash(currentBlock);
            if (currentBlock.hash !== recalculatedHash) {
                console.error(`Tamper detected at block ${currentBlock.index}: Hash mismatch.`);
                return false;
            }

            // Verify link to previous block
            if (currentBlock.previousHash !== previousBlock.hash) {
                console.error(`Tamper detected at block ${currentBlock.index}: Link mismatch.`);
                return false;
            }
        }
        return true;
    }


    save() {
        localStorage.setItem('electrohub_chain', JSON.stringify(this.chain));
    }

    getChainHTML() {
        if (!this.chain.length) return '<p>No blocks in the chain.</p>';
        return this.chain.map(b => `
            <div style="border-bottom:1px solid #ccc;padding:0.3rem 0;">
                <strong>Block #${b.index}</strong> <span style="color:#1b5e20;">${b.hash.substring(0, 10)}...</span><br>
                <small>Prev: ${b.previousHash.substring(0, 10)}... | ${new Date(b.timestamp).toLocaleString()}</small><br>
                <small>Data: ${JSON.stringify(b.data)}</small>
            </div>
        `).join('');
    }
}

export const blockchain = new Blockchain();
