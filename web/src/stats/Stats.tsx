import { Header } from '../Header'
import styles from './Stats.module.css'

/** What my saved playlist and ratings add up to. */
export function Stats() {
  return (
    <>
      <Header />
      <main className={styles.page}>
        <h1 className={styles.heading}>Stats</h1>
      </main>
    </>
  )
}
