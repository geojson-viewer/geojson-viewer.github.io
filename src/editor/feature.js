import { display, parseGeoJSON } from '../lib/geojson.js'
import { t } from '../lib/i18n.js'

export function setText(feature, key, value) {
  feature.properties ??= {}
  feature.properties[key] = value
}

export function editFeature(json, index, apply) {
  const original = JSON.parse(json).features[index]
  const point = original.geometry.type === 'Point'
  const dialog = document.querySelector('#properties')
  const form = dialog.querySelector('form')
  const fields = form.elements
  const message = dialog.querySelector('[role=alert]')
  const { name, description, ...attributes } = original.properties ?? {}
  fields.titleText.value = display(name)
  fields.details.value = display(description)
  fields.attributes.value = JSON.stringify(attributes, null, 2)
  fields.position.value = point ? original.geometry.coordinates.join(',') : ''
  fields.position.closest('label').hidden = !point
  const initial = new FormData(form)
  message.hidden = true
  form.onsubmit = async event => {
    event.preventDefault()
    try {
      const doc = JSON.parse(json)
      const feature = doc.features[index]
      if (point && fields.position.value !== initial.get('position')) {
        const coords = fields.position.value.split(',').map(v => v.trim())
        if (coords.length < 2 || coords.some(n => !n || !Number.isFinite(Number(n))) ||
            Math.abs(coords[0]) > 180 || Math.abs(coords[1]) > 90) throw Error(t.coordinates + ' · ±180°, ±90°')
        feature.geometry.coordinates = coords.map(Number)
        delete feature.geometry.bbox
        delete feature.bbox
        delete doc.bbox
      }
      if (fields.attributes.value !== initial.get('attributes')) {
        const props = JSON.parse(fields.attributes.value)
        if (!props || typeof props !== 'object' || Array.isArray(props) || 'name' in props || 'description' in props) {
          throw Error('properties · JSON { } · ' + t.invalid)
        }
        if (name !== undefined) props.name = name
        if (description !== undefined) props.description = description
        feature.properties = props
      }
      if (fields.titleText.value !== initial.get('titleText')) setText(feature, 'name', fields.titleText.value)
      if (fields.details.value !== initial.get('details')) setText(feature, 'description', fields.details.value)
      await apply(parseGeoJSON(doc))
      dialog.close()
    } catch (error) {
      message.textContent = error.message
      message.hidden = false
    }
  }
  dialog.onclose = () => {
    form.reset()
    form.querySelector('details').open = false
    form.onsubmit = null
    dialog.onclose = null
  }
  dialog.showModal()
}
