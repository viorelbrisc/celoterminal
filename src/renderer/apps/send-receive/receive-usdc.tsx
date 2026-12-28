import { clipboard } from 'electron'
import type { ContractKit } from '@celo/contractkit'
import BigNumber from 'bignumber.js'
import * as React from 'react'
import {
	Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress,
	MenuItem, TextField, Typography,
} from '@material-ui/core'

import type { Account } from '../../../lib/accounts/accounts'
import { CFG } from '../../../lib/cfg'
import Erc20Contract from '../../../lib/erc20/erc20-contract'
import Link from '../../components/link'
import useOnChainState from '../../state/onchain-state'
import { monospaceFont } from '../../styles'
import { canReceive, celoUSDC, readDepositBalance, sources, usdcRoute } from './usdc-deposit'

const ReceiveDialog = (props: { address: string, onClose: () => void }): JSX.Element => {
	const { address } = props
	const [source, setSource] = React.useState('')
	const [copied, setCopied] = React.useState(false)
	const [initial, setInitial] = React.useState<BigNumber>()
	const { fetched, isFetching, fetchError, refetch } = useOnChainState(React.useCallback(
		async (kit: ContractKit) => readDepositBalance(
			await kit.web3.eth.getChainId(), address, new Erc20Contract(kit, celoUSDC)
		), [address]
	), { noErrorPropagation: true, autoRefetchSecs: 0 })
	React.useEffect(() => {
		if (fetched && !initial) setInitial(fetched)
	}, [fetched, initial])

	const change = fetched && initial && fetched.minus(initial)
	const route = usdcRoute(source)
	return (
		<Dialog open onClose={props.onClose} fullWidth maxWidth="xs" aria-labelledby="receive-usdc-title">
			<DialogTitle id="receive-usdc-title">Receive USDC on Celo</DialogTitle>
			<DialogContent>
				{isFetching && <LinearProgress />}
				{fetchError && <Typography color="error" role="alert">
					Could not verify native USDC on Celo mainnet. Check your network and try again.
				</Typography>}
				{fetched && !isFetching && <>
					<Typography>Use native USDC on Celo mainnet. Do not select cUSD or Optics USDC.</Typography>
					<Box my={1} style={{ ...monospaceFont, overflowWrap: 'anywhere' }}>{address}</Box>
					<Button variant="outlined" size="small" onClick={() => {
						clipboard.writeText(address)
						setCopied(true)
					}}>{copied ? 'Address copied' : 'Copy receiving address'}</Button>
					<Box my={2} role="status">
						<Typography>Balance: {fetched.shiftedBy(-6).toFixed()} USDC</Typography>
						{change && !change.isZero() && <Typography variant="body2">
							Net change since opening: {change.isPositive() ? '+' : ''}{change.shiftedBy(-6).toFixed()} USDC.
							This includes all account activity.
						</Typography>}
					</Box>
					<TextField select fullWidth label="Bridge from another network" value={source}
						onChange={e => setSource(e.target.value)}>
						<MenuItem value="">Already on Celo</MenuItem>
						{sources.map(s => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
					</TextField>
					{route && <Box mt={2}>
						<Typography variant="body2" paragraph>
							Enter your amount on Bitpont. Verify the receiving address above, minimum received,
							fees and gas before signing in your source wallet.
						</Typography>
						<Link href={route}>Compare USDC bridges on Bitpont (opens browser)</Link>
					</Box>}
				</>}
			</DialogContent>
			<DialogActions>
				<Button disabled={isFetching} onClick={refetch}>Refresh balance</Button>
				<Button onClick={props.onClose}>Close</Button>
			</DialogActions>
		</Dialog>
	)
}

export default function ReceiveUSDC({ account }: { account: Pick<Account, 'address' | 'type'> }): JSX.Element | null {
	const [open, setOpen] = React.useState(false)
	if (!canReceive(CFG().chainId, account)) return null
	return (
		<>
			<Button size="small" color="primary" onClick={() => setOpen(true)}>
				Receive USDC
			</Button>
			{open && <ReceiveDialog address={account.address} onClose={() => setOpen(false)} />}
		</>
	)
}
