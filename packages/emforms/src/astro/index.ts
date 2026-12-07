/**
 * Site Components Entry (`componentsEntry`)
 *
 * `.astro` files ship as source and are compiled by the site. Pages import `emforms/astro/Form.astro`.
 */

/**
 * Internal Dependencies
 */
import FormBlock from 'emforms/astro/FormBlock.astro';
import { BLOCK_TYPE } from '@/plugin/meta';

/** PT block renderers EmDash merges into `<PortableText>`. */
export const blockComponents = { [BLOCK_TYPE]: FormBlock };
