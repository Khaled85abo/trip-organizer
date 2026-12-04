declare module '@parse/s3-files-adapter' {
  const S3Adapter: new (options: Record<string, unknown>) => unknown;
  export default S3Adapter;
}
