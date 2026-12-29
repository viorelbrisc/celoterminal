import BigNumber from 'bignumber.js'
import { erc20Registry } from '../../../lib/erc20/registry'
import { canReceive, celoUSDC, readDepositBalance, sources, usdcRoute } from './usdc-deposit'

const address = '0x1111111111111111111111111111111111111111'

test('uses the native Celo USDC contract even if the registry has other USDC tokens', () => {
	const native = erc20Registry.find(t => t.addresses.mainnet === celoUSDC)
	expect(native?.name).toBe('USD Coin')
	expect(native?.decimals).toBe(6)
	expect(native?.symbol.trim()).toBe('USDC')
})

test('only enables locally controlled accounts on Celo mainnet', () => {
	expect(canReceive('42220', { type: 'local', address })).toBe(true)
	expect(canReceive('42220', { type: 'ledger', address })).toBe(true)
	expect(canReceive('42220', { type: 'multisig', address })).toBe(false)
	expect(canReceive('42220', { type: 'address-only', address })).toBe(false)
	expect(canReceive('44787', { type: 'local', address })).toBe(false)
	expect(canReceive('42220', { type: 'local', address: 'invalid' })).toBe(false)
	expect(canReceive('42220', { type: 'local', address: '0x' + '0'.repeat(40) })).toBe(false)
})

test('opens only known USDC pairs without attaching an account', () => {
	expect(sources.map(s => s.id)).toEqual(['base', 'arbitrum', 'optimism', 'polygon', 'ethereum'])
	for (const { id } of sources) {
		expect(usdcRoute(id)).toBe(`https://www.bitpont.com/bridge/${id}/usdc/evm-42220/usdc/`)
	}
	for (const id of ['', 'celo', 'base?recipient=abc', '../ethereum', 'solana']) {
		expect(usdcRoute(id)).toBeUndefined()
	}
})

test('checks the connected RPC and decimals before requesting a balance', async () => {
	const token = {
		decimals: async () => 18,
		balanceOf: async () => { throw new Error('unexpected balance read') },
	}
	await expect(readDepositBalance(1, address, token)).rejects.toThrow('mainnet')
	await expect(readDepositBalance(42220, address, token)).rejects.toThrow('decimals')
})

test('accepts zero and exact integer balances, rejects invalid or failed reads', async () => {
	const token = (amount: string) => ({
		decimals: async () => 6,
		balanceOf: async (recipient: string) => {
			expect(recipient).toBe(address)
			if (!amount) throw new Error('offline')
			return new BigNumber(amount)
		},
	})
	for (const amount of ['0', '1', '999999999999999999999999']) {
		const value = await readDepositBalance(42220, address, token(amount))
		expect(value.toFixed()).toBe(amount)
	}
	for (const amount of ['-1', 'NaN', '1.1']) {
		await expect(readDepositBalance(42220, address, token(amount))).rejects.toThrow('balance')
	}
	await expect(readDepositBalance(42220, address, token(''))).rejects.toThrow('offline')
})

test('closing during the chain check skips the token and balance calls', async () => {
	const token = {
		decimals: async () => { throw new Error('unexpected decimals read') },
		balanceOf: async () => { throw new Error('unexpected balance read') },
	}
	await expect(readDepositBalance(42220, address, token, () => true)).rejects.toThrow('cancelled')
})

test('changing accounts during the token check skips the old balance call', async () => {
	let cancelled = false
	const token = {
		decimals: async () => {
			cancelled = true
			return 6
		},
		balanceOf: async () => { throw new Error('unexpected balance read') },
	}
	await expect(readDepositBalance(42220, address, token, () => cancelled)).rejects.toThrow('cancelled')
})
