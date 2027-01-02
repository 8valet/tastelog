import styles from './loading.module.css';

// Static and anonymous. The workspace still waits for the server's owner check.
export default function LoadingLibrary() {
  return <main className={styles.loading} aria-busy="true">
    <p role="status">Opening TasteLog…</p>
    <div aria-hidden="true"><i/><i/><i/><i/></div>
  </main>;
}
