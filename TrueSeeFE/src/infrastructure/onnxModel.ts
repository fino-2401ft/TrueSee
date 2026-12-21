type OrtModule = Pick<
  typeof import('onnxruntime-react-native'),
  'InferenceSession' | 'Tensor'
>;
type Session = import('onnxruntime-react-native').InferenceSession;

export interface OnnxModel {
  run(
    inputName: string,
    values: Float32Array,
    dims: readonly number[],
  ): Promise<Record<string, Float32Array>>;
}

/** Loads the runtime and the model on first use; a failed load can be retried. */
export function createOnnxModel(
  load: () => Promise<{ ort: OrtModule; source: string }>,
): OnnxModel {
  let opened: Promise<{ ort: OrtModule; session: Session }> | null = null;

  function open() {
    opened ??= (async () => {
      const { ort, source } = await load();
      return { ort, session: await ort.InferenceSession.create(source) };
    })().catch((err: unknown) => {
      opened = null;
      throw err;
    });
    return opened;
  }

  return {
    async run(inputName, values, dims) {
      const { ort, session } = await open();
      const output = await session.run({
        [inputName]: new ort.Tensor('float32', values, dims),
      });
      return Object.fromEntries(
        Object.entries(output).map(([name, tensor]) => [
          name,
          tensor.data as Float32Array,
        ]),
      );
    },
  };
}
