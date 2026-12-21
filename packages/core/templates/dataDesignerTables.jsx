import React from 'react'

export const DATA_TABLE_VERTICAL = (
  <table>
    <thead>
      <tr>
        <th scope='col'>Category</th>
        <th scope='col'>Value</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Georgia</td>
        <td>100</td>
      </tr>
      <tr>
        <td>Florida</td>
        <td>150</td>
      </tr>
    </tbody>
  </table>
)

export const DATA_TABLE_HORIZONTAL = (
  <table>
    <thead>
      <tr>
        <th scope='col'>Category</th>
        <th scope='col'>Georgia</th>
        <th scope='col'>Florida</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <th scope='row'>Value</th>
        <td>100</td>
        <td>150</td>
      </tr>
    </tbody>
  </table>
)

export const DATA_TABLE_SINGLE_ROW = (
  <table>
    <thead>
      <tr>
        <th scope='col'>Year</th>
        <th scope='col'>Cases</th>
        <th scope='col'>Deaths</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>2022</td>
        <td>100</td>
        <td>5</td>
      </tr>
      <tr>
        <td>2023</td>
        <td>150</td>
        <td>8</td>
      </tr>
    </tbody>
  </table>
)

export const DATA_TABLE_MULTI_ROW = (
  <table>
    <thead>
      <tr>
        <th scope='col'>Year</th>
        <th scope='col'>Measure</th>
        <th scope='col'>Value</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>2022</td>
        <td>Cases</td>
        <td>100</td>
      </tr>
      <tr>
        <td>2022</td>
        <td>Deaths</td>
        <td>5</td>
      </tr>
    </tbody>
  </table>
)
